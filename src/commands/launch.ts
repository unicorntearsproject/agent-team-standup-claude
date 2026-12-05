/**
 * `ats start <role> [-- claude options]` and `ats open [role]`.
 *
 * - `start` prepares the role, then runs `claude` in its folder with the role's session name,
 *   model and effort (the folder's settings carry the guard and hooks).
 * - `open` opens a role's folder in VS Code (a window per role), or with no role the `roles/`
 *   folder for the tab-per-role layout.
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { teamRoles } from '../catalog.ts';
import { UsageError } from '../errors.ts';
import { planFiles } from '../generate/plan.ts';
import { writePlan } from '../generate/prepare.ts';
import { out } from '../log.ts';
import { ROLES_DIR } from '../paths.ts';
import { loadTeamFrom } from './team-arg.ts';

function parse(args: string[]) {
  const split = args.indexOf('--');
  const own = split >= 0 ? args.slice(0, split) : args;
  const extra = split >= 0 ? args.slice(split + 1) : [];
  const { values, positionals } = parseArgs({
    args: own,
    allowPositionals: true,
    options: { team: { type: 'string' }, help: { type: 'boolean', short: 'h' } },
  });
  return { values, role: positionals[0], extra };
}

/** The `claude` arguments for a role: exposed for tests. */
export function claudeArgs(
  session: string,
  model: string,
  effort: string,
  extra: string[],
): string[] {
  return ['--name', session, '--model', model, '--effort', effort, ...extra];
}

export async function start(args: string[]): Promise<number> {
  const { values, role: id, extra } = parse(args);
  if (values.help || !id) {
    out('Usage: ats start <role> [--team DIR] [-- claude options]');
    return values.help ? 0 : 64;
  }
  const config = loadTeamFrom(values.team);
  const role = teamRoles(config).find((r) => r.id === id);
  if (!role) throw new UsageError(`"${id}" is not on this team (see roles/TEAM.md)`);
  writePlan(config.root, planFiles(config, [id]).files);
  const result = spawnSync('claude', claudeArgs(role.session, role.model, role.effort, extra), {
    cwd: join(config.root, ROLES_DIR, id),
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.error) throw new UsageError(`could not run claude: ${result.error.message}`);
  return result.status ?? 1;
}

export async function open(args: string[]): Promise<number> {
  const { values, role: id } = parse(args);
  if (values.help) {
    out('Usage: ats open [role] [--team DIR]   (no role: the roles/ folder, for a tab per role)');
    return 0;
  }
  const config = loadTeamFrom(values.team);
  if (id && !teamRoles(config).some((r) => r.id === id))
    throw new UsageError(`"${id}" is not on this team`);
  writePlan(config.root, planFiles(config, id ? [id] : []).files);
  const folder = id ? join(config.root, ROLES_DIR, id) : join(config.root, ROLES_DIR);
  const result = spawnSync('code', [id ? '--new-window' : '--reuse-window', folder], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.error)
    throw new UsageError(`could not run VS Code's \`code\` command: ${result.error.message}`);
  if (!id) {
    out('In each new Claude tab, type /role <name> to take a role. TEAM.md lists them.');
    out('Or run ats seed-sessions once to list every role, named, in the session list.');
  }
  return result.status ?? 1;
}
