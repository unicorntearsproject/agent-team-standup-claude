/**
 * `ats seed-sessions [--team DIR] [--model M] [--force] [--dry-run]`: puts every role in the
 * session list of the `roles/` folder, already named, for the VS Code tab layout.
 *
 * For each role without a session, it runs one short headless turn in `roles/`:
 * `claude -p "/role <id>" --session-id <uuid> --name <session name> …`. The kit picks the
 * session ID, so it records the claim in `.ats/sessions.json` itself (only after the run
 * succeeds); the `/role` turn loads the brief, so the session is ready when resumed, and
 * the naming hooks keep its name on later restarts. Each run is a billed model turn, so this
 * never runs by itself; it prints what it spent.
 */
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { type TeamRole, teamRoles } from '../catalog.ts';
import type { TeamConfig } from '../config/types.ts';
import { planFiles } from '../generate/plan.ts';
import { writePlan } from '../generate/prepare.ts';
import { readRegistry, recordClaim } from '../hooks/registry.ts';
import { log, out } from '../log.ts';
import { ROLES_DIR } from '../paths.ts';
import { loadTeamFrom } from './team-arg.ts';

/** Turns allowed per seeding run: enough for the reply, or a read of the brief file. */
export const SEED_MAX_TURNS = 3;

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

/** The `claude` arguments that seed one role's session: exposed for tests. */
export function seedArgs(role: TeamRole, sessionId: string, model?: string): string[] {
  return [
    '-p',
    `/role ${role.id}`,
    '--session-id',
    sessionId,
    '--name',
    role.session,
    '--model',
    model ?? role.model,
    '--effort',
    role.effort,
    '--max-turns',
    String(SEED_MAX_TURNS),
    '--output-format',
    'json',
  ];
}

/** The roles that have no session yet (all of them with `force`). */
export function rolesToSeed(config: TeamConfig, force: boolean): TeamRole[] {
  const claimed = new Set(Object.values(readRegistry(config.root)).map((c) => c.role));
  return teamRoles(config).filter((role) => force || !claimed.has(role.id));
}

function costOf(stdout: string): number {
  try {
    const cost = (JSON.parse(stdout) as { total_cost_usd?: unknown }).total_cost_usd;
    return typeof cost === 'number' ? cost : 0;
  } catch {
    return 0;
  }
}

export interface SeedOptions {
  force?: boolean;
  dryRun?: boolean;
  model?: string;
}

/** Seeds the sessions; returns the number of roles that failed. */
export function seedSessions(
  config: TeamConfig,
  options: SeedOptions,
  run: ClaudeRunner = spawnClaude,
  newId: () => string = randomUUID,
): number {
  const cwd = join(config.root, ROLES_DIR);
  const roles = rolesToSeed(config, options.force ?? false);
  if (roles.length === 0) {
    out('Every role already has a session. Use --force to seed new ones.');
    return 0;
  }
  let failed = 0;
  let spent = 0;
  for (const role of roles) {
    const id = newId();
    const args = seedArgs(role, id, options.model);
    if (options.dryRun) {
      out(`claude ${args.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ')}`);
      continue;
    }
    const result = run(args, cwd);
    spent += costOf(result.stdout);
    if (result.code !== 0) {
      failed++;
      log.error(`${role.session}: claude exited ${result.code}: ${result.stderr.trim()}`);
      continue;
    }
    recordClaim(config.root, id, role.id);
    out(`${role.session}: seeded (${id})`);
  }
  if (!options.dryRun)
    out(`Seeded ${roles.length - failed} of ${roles.length}; cost $${spent.toFixed(2)}.`);
  return failed;
}

export async function run(args: string[]): Promise<number> {
  const { values } = parseArgs({
    args,
    options: {
      team: { type: 'string' },
      model: { type: 'string' },
      force: { type: 'boolean' },
      'dry-run': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    out('Usage: ats seed-sessions [--team DIR] [--model M] [--force] [--dry-run]');
    out('Puts every role in the session list of roles/, named, for the VS Code tab layout.');
    out('Each role costs one short model turn.');
    return 0;
  }
  const config = loadTeamFrom(values.team);
  if (config.launch.frontend !== 'vscode-tabs')
    log.warn(`launch.frontend is "${config.launch.frontend}"; seeded sessions suit vscode-tabs`);
  writePlan(config.root, planFiles(config).files);
  const options: SeedOptions = { force: values.force ?? false, dryRun: values['dry-run'] ?? false };
  if (values.model) options.model = values.model;
  return seedSessions(config, options) > 0 ? 1 : 0;
}
