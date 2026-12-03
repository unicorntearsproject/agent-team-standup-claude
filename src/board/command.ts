/**
 * `ats board check|render|publish`: validate, build and publish the in-flight board.
 *
 * - `check` validates every file and lists every problem (exit 1 when any).
 * - `render` validates, reads the optional environments panel and writes `<out>/index.html`.
 * - `publish` renders, then uploads the page to S3 and optionally invalidates CloudFront.
 *   A board that does not validate is never published, so the last good page stays up.
 */
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { ConfigError, UsageError } from '../errors.ts';
import { log, out } from '../log.ts';
import { createEnvsAdapter, type Envs, type EnvsConfig, parseEnvs } from './envs.ts';
import { publish, publishCommands } from './publish.ts';
import { renderBoard } from './render.ts';
import type { Runner } from './runner.ts';
import { validate } from './schema.ts';
import type { StageOptions } from './types.ts';

export const USAGE = `Usage: ats board <check|render|publish> [options]

  --board DIR          the board folder (default: board)
  --out DIR            where index.html is written (default: out/board)
  --envs FILE          environments panel: envs JSON, or an adapter setting
                       ({"adapter": "ecs", "targets": [...]} or {"adapter": "file", "path": "..."})
  --stages a,b,c       the stages, in board order (default: proposed,local,dev,staging,production,parked)
  --done STAGE         the stage that means shipped (default: production)
  --parked STAGE       the stage for stopped work (default: parked, when listed)
  --bucket B --prefix P --profile X --region R --distribution ID
                       where publish uploads (bucket and prefix are required)
  --dry-run            publish prints the aws commands instead of running them`;

const OPTIONS = {
  board: { type: 'string', default: 'board' },
  out: { type: 'string', default: 'out/board' },
  envs: { type: 'string' },
  stages: { type: 'string' },
  done: { type: 'string' },
  parked: { type: 'string' },
  bucket: { type: 'string' },
  prefix: { type: 'string' },
  profile: { type: 'string' },
  region: { type: 'string' },
  distribution: { type: 'string' },
  'dry-run': { type: 'boolean', default: false },
  help: { type: 'boolean', short: 'h', default: false },
} as const;

type Values = ReturnType<typeof parse>['values'];

function parse(args: string[]) {
  try {
    return parseArgs({ args, options: OPTIONS, allowPositionals: true, strict: true });
  } catch (error) {
    throw new UsageError(`board: ${(error as Error).message}`);
  }
}

function stageOptions(values: Values): StageOptions {
  const options: StageOptions = {};
  if (values.stages !== undefined) {
    options.stages = values.stages
      .split(',')
      .map((stage) => stage.trim())
      .filter(Boolean);
    if (options.stages.length === 0)
      throw new UsageError('board: --stages needs at least one stage');
  }
  if (values.done !== undefined) options.doneStage = values.done;
  if (values.parked !== undefined) options.parkedStage = values.parked;
  return options;
}

/** Reads `--envs FILE`: plain envs data, or an `{ "adapter": ... }` setting to run. */
export async function readEnvs(file: string, runner?: Runner): Promise<Envs> {
  const data: unknown = JSON.parse(readFileSync(file, 'utf8'));
  if (data === null || typeof data !== 'object' || !('adapter' in data))
    return parseEnvs(file, data);
  const config = data as EnvsConfig;
  if (config.adapter === 'file' && typeof config.path === 'string') {
    return createEnvsAdapter(config, runner).read();
  }
  if (config.adapter === 'ecs' && Array.isArray(config.targets)) {
    return createEnvsAdapter(config, runner).read();
  }
  throw new ConfigError(file, [
    "'adapter' must be \"file\" (with 'path') or \"ecs\" (with 'targets')",
  ]);
}

function check(values: Values, stages: StageOptions): number {
  const problems = validate(values.board, stages);
  if (problems.length > 0) {
    for (const problem of problems) log.error(`board: ${problem}`);
    return 1;
  }
  out('board: data OK');
  return 0;
}

async function render(
  values: Values,
  stages: StageOptions,
  runner?: Runner,
): Promise<string | null> {
  const problems = validate(values.board, stages);
  if (problems.length > 0) {
    for (const problem of problems) log.error(`board: ${problem}`);
    return null;
  }
  const envs = values.envs !== undefined ? await readEnvs(values.envs, runner) : undefined;
  const file = renderBoard({
    boardDir: values.board,
    out: values.out,
    ...stages,
    ...(envs ? { envs } : {}),
  });
  out(`board: wrote ${file}`);
  return file;
}

/** Runs `ats board …`; returns the exit code. `runner` is for tests. */
export async function run(args: string[], runner?: Runner): Promise<number> {
  const { values, positionals } = parse(args);
  if (values.help) {
    out(USAGE);
    return 0;
  }
  const [action, ...extra] = positionals;
  if (extra.length > 0) throw new UsageError(`board: unexpected argument ${extra[0]}`);
  const stages = stageOptions(values);
  if (action === 'check') return check(values, stages);
  if (action === 'render') return (await render(values, stages, runner)) ? 0 : 1;
  if (action !== 'publish') {
    throw new UsageError(
      action ? `board: unknown action ${action}` : 'board: an action is required',
    );
  }
  if (!values.bucket || !values.prefix)
    throw new UsageError('board: publish needs --bucket and --prefix');
  const target = {
    bucket: values.bucket,
    prefix: values.prefix,
    profile: values.profile,
    region: values.region,
    distribution: values.distribution,
  };
  publishCommands({ ...target, file: 'index.html' }); // checks every value before rendering
  const file = await render(values, stages, runner);
  if (!file) return 1;
  return publish({ ...target, file, dryRun: values['dry-run'], ...(runner ? { runner } : {}) });
}
