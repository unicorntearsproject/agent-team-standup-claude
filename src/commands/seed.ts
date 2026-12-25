/**
 * `ats seed-sessions [--team DIR] [--force] [--dry-run]` and
 * `ats seed-sessions --fix-models [role…]`: put every role in the session list of `roles/`,
 * already named, for the VS Code tab layout, on the model and effort chosen for that role.
 *
 * Seeding runs one short headless turn per role without a session, at the team root (the
 * folder you open in VS Code):
 * `claude -p "/role <id>" --session-id <uuid> --name <session name> --model … --effort …`.
 * A session keeps the model and effort of its turns, so seeding always uses the role's own
 * (TEAM.md); there is deliberately no override. The kit picks the session ID and records the
 * claim in `.ats/sessions.json` only after the run succeeds.
 *
 * `--fix-models` repairs sessions that ran on the wrong model: it resumes each claimed
 * session, in the folder it runs in, for one short turn on its role's model and effort,
 * which become its latest.
 *
 * Every run is a billed model turn, so none of this runs by itself; it prints what it spent.
 */
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { type TeamRole, teamRoles } from '../catalog.ts';
import type { TeamConfig } from '../config/types.ts';
import { UsageError } from '../errors.ts';
import { planFiles } from '../generate/plan.ts';
import { writePlan } from '../generate/prepare.ts';
import { claimFolder, readRegistry, recordClaim } from '../hooks/registry.ts';
import { log, out } from '../log.ts';
import { loadTeamFrom } from './team-arg.ts';

/** Turns allowed per seeding run: enough for the reply, or a read of the brief file. */
export const SEED_MAX_TURNS = 3;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SeedRun {
  code: number;
  stdout: string;
  stderr: string;
}
export type ClaudeRunner = (args: string[], cwd: string) => SeedRun;

const spawnClaude: ClaudeRunner = (args, cwd) => {
  const result = spawnSync('claude', args, {
    cwd,
    encoding: 'utf8',
    timeout: 300_000,
    shell: process.platform === 'win32',
  });
  if (result.error) return { code: 127, stdout: '', stderr: result.error.message };
  return { code: result.status ?? 1, stdout: result.stdout, stderr: result.stderr };
};

/** The role's own model and effort, as `claude` options. */
function modelArgs(role: TeamRole): string[] {
  return ['--model', role.model, '--effort', role.effort];
}

/** The `claude` arguments that seed one role's session: exposed for tests. */
export function seedArgs(role: TeamRole, sessionId: string): string[] {
  return [
    '-p',
    `/role ${role.id}`,
    '--session-id',
    sessionId,
    '--name',
    role.session,
    ...modelArgs(role),
    '--max-turns',
    String(SEED_MAX_TURNS),
    '--output-format',
    'json',
  ];
}

/** The `claude` arguments that put an existing session back on its role's model and effort. */
export function fixArgs(role: TeamRole, sessionId: string): string[] {
  return [
    '-p',
    `Your model and effort are now your role's (${role.model}, ${role.effort}). Reply with one word: ready.`,
    '--resume',
    sessionId,
    ...modelArgs(role),
    '--max-turns',
    '1',
    '--output-format',
    'json',
  ];
}

/** The roles that have no session yet (all of them with `force`). */
export function rolesToSeed(config: TeamConfig, force: boolean): TeamRole[] {
  const claimed = new Set(Object.values(readRegistry(config.root)).map((c) => c.role));
  return teamRoles(config).filter((role) => force || !claimed.has(role.id));
}

/** The claimed sessions to repair, optionally only for some roles. */
export function sessionsToFix(
  config: TeamConfig,
  only: string[],
): { id: string; role: TeamRole; folder: string }[] {
  const roles = new Map(teamRoles(config).map((role) => [role.id, role]));
  const unknown = only.filter((id) => !roles.has(id));
  if (unknown.length > 0) throw new UsageError(`not on this team: ${unknown.join(', ')}`);
  return Object.entries(readRegistry(config.root)).flatMap(([id, claim]) => {
    const role = roles.get(claim.role);
    const wanted = only.length === 0 || only.includes(claim.role);
    return role && wanted && UUID.test(id) ? [{ id, role, folder: claimFolder(claim) }] : [];
  });
}

interface RunResult {
  total_cost_usd?: unknown;
  subtype?: unknown;
}

function parsed(stdout: string): RunResult {
  try {
    return JSON.parse(stdout) as RunResult;
  } catch {
    return {};
  }
}

function costOf(stdout: string): number {
  const cost = parsed(stdout).total_cost_usd;
  return typeof cost === 'number' ? cost : 0;
}

/**
 * A run that stopped at `--max-turns` exits 1 with `subtype: "error_max_turns"` (checked
 * against Claude Code 2.1.358, 2026-12-25), but its session exists and is named: a role on
 * high effort may spend its turns checking its setup. That counts as done.
 */
export function stoppedAtTurnLimit(stdout: string): boolean {
  return parsed(stdout).subtype === 'error_max_turns';
}

interface Job {
  role: TeamRole;
  id: string;
  args: string[];
  /** Relative to the team root. */
  folder: string;
  done?: () => void;
}

/** Runs the jobs in `roles/`; returns how many failed. */
function runJobs(
  config: TeamConfig,
  jobs: Job[],
  verb: string,
  dryRun: boolean,
  run: ClaudeRunner,
) {
  let failed = 0;
  let spent = 0;
  for (const job of jobs) {
    if (dryRun) {
      out(`claude ${job.args.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ')}`);
      continue;
    }
    const result = run(job.args, join(config.root, job.folder));
    spent += costOf(result.stdout);
    const limited = result.code !== 0 && stoppedAtTurnLimit(result.stdout);
    if (result.code !== 0 && !limited) {
      failed++;
      log.error(`${job.role.session}: claude exited ${result.code}: ${result.stderr.trim()}`);
      continue;
    }
    job.done?.();
    const note = limited ? '; it stopped at the turn limit, which is fine' : '';
    out(
      `${job.role.session}: ${verb} on ${job.role.model}, ${job.role.effort} effort (${job.id})${note}`,
    );
  }
  if (!dryRun) {
    out(`Done ${jobs.length - failed} of ${jobs.length}; cost $${spent.toFixed(2)}.`);
    out(
      "These sessions belong to the claude command's sign-in. If you switch VS Code to another account, use /role in new tabs instead.",
    );
  }
  return failed;
}

export interface SeedOptions {
  force?: boolean;
  dryRun?: boolean;
}

/** Seeds the sessions; returns the number of roles that failed. */
export function seedSessions(
  config: TeamConfig,
  options: SeedOptions,
  run: ClaudeRunner = spawnClaude,
  newId: () => string = randomUUID,
): number {
  const roles = rolesToSeed(config, options.force ?? false);
  if (roles.length === 0) {
    out('Every role already has a session. Use --force to seed new ones.');
    return 0;
  }
  const jobs = roles.map((role) => {
    const id = newId();
    return {
      role,
      id,
      args: seedArgs(role, id),
      folder: '.',
      done: () => recordClaim(config.root, id, role.id, '.'),
    };
  });
  return runJobs(config, jobs, 'seeded', options.dryRun ?? false, run);
}

/** Puts claimed sessions back on their roles' models; returns the number that failed. */
export function fixModels(
  config: TeamConfig,
  only: string[],
  dryRun: boolean,
  run: ClaudeRunner = spawnClaude,
): number {
  const sessions = sessionsToFix(config, only);
  if (sessions.length === 0) {
    out('No claimed sessions to fix.');
    return 0;
  }
  const jobs = sessions.map(({ id, role, folder }) => ({
    role,
    id,
    folder,
    args: fixArgs(role, id),
  }));
  return runJobs(config, jobs, 'set', dryRun, run);
}

const USAGE = `Usage: ats seed-sessions [--team DIR] [--force] [--dry-run]
       ats seed-sessions --fix-models [role…] [--team DIR] [--dry-run]
Puts every role in the team folder's session list, named, on its own model and effort.
--fix-models puts claimed sessions back on their roles' models. Each session costs one turn.`;

export async function run(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      team: { type: 'string' },
      force: { type: 'boolean' },
      'fix-models': { type: 'boolean' },
      'dry-run': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    out(USAGE);
    return 0;
  }
  if (positionals.length > 0 && !values['fix-models'])
    throw new UsageError('roles can be named only with --fix-models');
  const config = loadTeamFrom(values.team);
  const dryRun = values['dry-run'] ?? false;
  if (values['fix-models']) return fixModels(config, positionals, dryRun) > 0 ? 1 : 0;
  if (config.launch.frontend !== 'vscode-tabs')
    log.warn(`launch.frontend is "${config.launch.frontend}"; seeded sessions suit vscode-tabs`);
  writePlan(config.root, planFiles(config).files);
  return seedSessions(config, { force: values.force ?? false, dryRun }) > 0 ? 1 : 0;
}
