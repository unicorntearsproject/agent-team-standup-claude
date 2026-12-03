/**
 * `ats init [DIR] [--answers FILE] [--framework SPEC] [--no-install]`: creates a team.
 *
 * Asks the setup questions (or reads them from an answers file written by an agent), writes
 * the team's files, then runs `yarn install` and `yarn ats prepare` in the team folder so
 * the hooks point at the team's own copy of the framework.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { UsageError } from '../errors.ts';
import { log, out } from '../log.ts';
import { type Answers, readAnswers } from './answers.ts';
import { askAnswers, terminalPrompter } from './questions.ts';
import { FRAMEWORK_SPEC, scaffold } from './scaffold.ts';

function yarn(dir: string, ...args: string[]): boolean {
  const result = spawnSync('yarn', args, {
    cwd: dir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  return result.status === 0;
}

/**
 * The framework dependency spec. Yarn's `link:` installs no bins, so `yarn ats` would never
 * work in the team; `portal:` is the local-checkout form that does.
 */
export function frameworkSpec(spec: string | undefined): string {
  if (spec === undefined) return FRAMEWORK_SPEC;
  if (spec.startsWith('link:'))
    throw new UsageError(
      `--framework ${spec}: use portal:${spec.slice(5)} (link: installs no ats command)`,
    );
  return spec;
}

export async function run(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      answers: { type: 'string' },
      framework: { type: 'string' },
      'no-install': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    out('Usage: ats init [DIR] [--answers FILE] [--framework SPEC] [--no-install]');
    out('Creates a team folder (default: the current folder). See docs/getting-started.md.');
    return 0;
  }
  const spec = frameworkSpec(values.framework);
  const root = resolve(positionals[0] ?? '.');
  if (existsSync(resolve(root, 'team.toml')))
    throw new UsageError(`${root} already has a team.toml`);
  mkdirSync(root, { recursive: true });
  let answers: Answers;
  if (values.answers) {
    answers = readAnswers(values.answers);
  } else {
    const prompter = terminalPrompter();
    try {
      answers = await askAnswers(root, prompter);
    } finally {
      prompter.close();
    }
  }
  const written = scaffold(root, answers, spec);
  out(`\nCreated ${written.join(', ')} in ${root}`);
  if (values['no-install']) {
    out('Next: yarn install, then yarn ats prepare, in the team folder.');
    return 0;
  }
  if (!yarn(root, 'install') || !yarn(root, 'ats', 'prepare')) {
    log.error(
      'Setup files are written, but install or prepare failed. Fix the error above, then run them again.',
    );
    return 1;
  }
  out(`\nThe team is ready. Start the Strategist: cd ${root} && yarn ats start strategist`);
  return 0;
}
