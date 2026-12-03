/**
 * The "what runs where" panel is pluggable: an `EnvsAdapter` returns, per environment, the
 * commit (or image tag) it runs and since when. Two adapters ship:
 *
 * - `file`: reads a JSON file shaped like `{ "production": { "commit": "abc1234", "since":
 *   "2026-12-01" } }`, written by whatever deploys the team's software.
 * - `ecs`: asks Amazon ECS which task definition each service runs and takes the image tag
 *   of its container (`aws ecs describe-services` then `describe-task-definition`).
 *
 * With no adapter configured the page hides the panel. An environment that cannot be read
 * is shown with a note instead of failing the whole board.
 */
import { readFileSync } from 'node:fs';
import { ConfigError } from '../errors.ts';
import { log } from '../log.ts';
import { type AwsTarget, awsGlobals, checkValue } from './aws-args.ts';
import { type Runner, spawnRunner } from './runner.ts';

/** What one environment runs. All fields are display text. */
export interface EnvStatus {
  commit?: string;
  since?: string;
  note?: string;
}

/** Environment name to status, in display order. */
export type Envs = Record<string, EnvStatus>;

/** A source of environment status for the panel. */
export interface EnvsAdapter {
  readonly name: string;
  read(): Promise<Envs>;
}

/** One ECS service to report on. `container` defaults to the task's first container. */
export interface EcsTarget {
  env: string;
  cluster: string;
  service: string;
  container?: string;
}

/** Settings of the `ecs` adapter. */
export interface EcsOptions extends AwsTarget {
  targets: EcsTarget[];
  runner?: Runner;
}

/** An adapter setting as written in a JSON file or team.toml. */
export type EnvsConfig =
  | { adapter: 'file'; path: string }
  | ({ adapter: 'ecs' } & Omit<EcsOptions, 'runner'>);

/** Reads environment status from a JSON file. Only string fields are kept. */
export function fileAdapter(path: string): EnvsAdapter {
  return {
    name: 'file',
    read: async () => parseEnvs(path, JSON.parse(readFileSync(path, 'utf8'))),
  };
}

/** Checks the shape of envs data, throwing `ConfigError` with every problem. */
export function parseEnvs(source: string, data: unknown): Envs {
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new ConfigError(source, ['envs must be an object of environment name to status']);
  }
  const envs: Envs = {};
  const problems: string[] = [];
  for (const [env, value] of Object.entries(data)) {
    if (value === null || typeof value !== 'object') {
      problems.push(
        `${env}: must be an object like { "commit": "abc1234", "since": "2026-12-01" }`,
      );
      continue;
    }
    const status: EnvStatus = {};
    for (const key of ['commit', 'since', 'note'] as const) {
      const field = (value as Record<string, unknown>)[key];
      if (field === undefined) continue;
      if (typeof field === 'string') status[key] = field;
      else problems.push(`${env}: '${key}' must be a string`);
    }
    envs[env] = status;
  }
  if (problems.length > 0) throw new ConfigError(source, problems);
  return envs;
}

/** The image tag of `image` (`repo/name:tag`), or its short digest; `unknown` if neither. */
export function imageTag(image: string): string {
  const at = image.indexOf('@');
  if (at !== -1) return image.slice(at + 1, at + 20);
  const last = image.slice(image.lastIndexOf('/') + 1);
  const colon = last.lastIndexOf(':');
  return colon === -1 ? 'unknown' : last.slice(colon + 1);
}

function sinceDate(registeredAt: unknown): string | undefined {
  if (typeof registeredAt === 'number')
    return new Date(registeredAt * 1000).toISOString().slice(0, 10);
  if (typeof registeredAt === 'string' && registeredAt !== '') return registeredAt.slice(0, 10);
  return undefined;
}

async function awsJson(runner: Runner, args: string[]): Promise<Record<string, unknown>> {
  const result = await runner('aws', [...args, '--output', 'json']);
  if (result.code !== 0) throw new Error(result.stderr.trim() || `aws exited ${result.code}`);
  return JSON.parse(result.stdout) as Record<string, unknown>;
}

interface EcsService {
  taskDefinition?: string;
  taskSets?: { status?: string; taskDefinition?: string }[];
}

interface EcsTaskDefinition {
  registeredAt?: unknown;
  containerDefinitions?: { name?: string; image?: string }[];
}

async function readEcsTarget(
  runner: Runner,
  globals: string[],
  target: EcsTarget,
): Promise<EnvStatus> {
  const services = await awsJson(runner, [
    'ecs',
    'describe-services',
    '--cluster',
    target.cluster,
    '--services',
    target.service,
    ...globals,
  ]);
  const service = (services.services as EcsService[] | undefined)?.[0];
  if (!service) throw new Error(`service ${target.service} not found`);
  const primary = service.taskSets?.find((set) => set.status === 'PRIMARY');
  const taskDefinition = primary?.taskDefinition ?? service.taskDefinition;
  if (!taskDefinition) throw new Error('the service has no task definition');
  const described = await awsJson(runner, [
    'ecs',
    'describe-task-definition',
    '--task-definition',
    taskDefinition,
    ...globals,
  ]);
  const definition = described.taskDefinition as EcsTaskDefinition | undefined;
  const containers = definition?.containerDefinitions ?? [];
  const container = target.container
    ? containers.find((entry) => entry.name === target.container)
    : containers[0];
  if (!container?.image) throw new Error('no container image found');
  const since = sinceDate(definition?.registeredAt);
  return { commit: imageTag(container.image), ...(since ? { since } : {}) };
}

/** Reads each target's running image tag from ECS through `runner` (default: real `aws`). */
export function ecsAdapter(options: EcsOptions): EnvsAdapter {
  const runner = options.runner ?? spawnRunner;
  const globals = awsGlobals(options);
  for (const target of options.targets) {
    checkValue('ecsName', target.cluster);
    checkValue('ecsName', target.service);
    if (target.container !== undefined) checkValue('container', target.container);
  }
  return {
    name: 'ecs',
    async read() {
      const envs: Envs = {};
      for (const target of options.targets) {
        try {
          envs[target.env] = await readEcsTarget(runner, globals, target);
        } catch (error) {
          log.warn(`board: could not read ${target.env} from ECS: ${(error as Error).message}`);
          envs[target.env] = { note: 'could not be read' };
        }
      }
      return envs;
    },
  };
}

/** Builds the adapter an `EnvsConfig` describes. */
export function createEnvsAdapter(config: EnvsConfig, runner?: Runner): EnvsAdapter {
  if (config.adapter === 'file') return fileAdapter(config.path);
  const { adapter: _adapter, ...options } = config;
  return ecsAdapter({ ...options, ...(runner ? { runner } : {}) });
}
