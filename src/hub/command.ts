/**
 * `ats hub sync|health|clone [--team DIR]`.
 *
 * - `sync`: commit, merge and push the hub checkout (exit 0 in sync, 1 error, 2 clash).
 * - `health`: read-only checks, one line each (exit 1 if any check fails). `--no-wiki` skips
 *   agent-wiki's own checks.
 * - `clone`: clones `hub.repo` into `hub.dir`, and copies the board's starter files into it
 *   when the board is on and the hub has none yet.
 */
import { cpSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { loadTeamFrom } from '../commands/team-arg.ts';
import { UsageError } from '../errors.ts';
import { log, out } from '../log.ts';
import { FRAMEWORK_DIR } from '../paths.ts';
import { Git } from './git.ts';
import { hubHealth } from './health.ts';
import { syncTeamHub } from './team-sync.ts';

export async function run(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      team: { type: 'string' },
      'no-wiki': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  const action = positionals[0];
  if (values.help || !action) {
    out('Usage: ats hub sync|health|clone [--team DIR] [--no-wiki]');
    return values.help ? 0 : 64;
  }
  const config = loadTeamFrom(values.team);
  if (!config.hub.enabled)
    throw new UsageError('the hub is off for this team ([hub] enabled = false)');
  const dir = join(config.root, config.hub.dir);
  if (action === 'sync') {
    const result = syncTeamHub(config);
    (result.code === 0 ? out : log.error)(`hub-sync: ${result.message}`);
    return result.code;
  }
  if (action === 'health') {
    const checks = hubHealth(config, { wiki: !values['no-wiki'] });
    for (const check of checks) out(`${check.status.padEnd(5)} ${check.text}`);
    return checks.some((check) => check.status === 'FAIL') ? 1 : 0;
  }
  if (action === 'clone') {
    if (existsSync(join(dir, '.git'))) {
      out(`hub: already checked out at ${dir}`);
    } else {
      if (!config.hub.repo) throw new UsageError('set [hub] repo in team.toml first');
      new Git(config.root).text('clone', '-q', '-b', config.hub.branch, config.hub.repo, dir);
      out(`hub: cloned ${config.hub.repo} into ${dir}`);
    }
    if (config.board.enabled && !existsSync(join(dir, 'board'))) {
      cpSync(join(FRAMEWORK_DIR, 'board', 'starter'), join(dir, 'board'), { recursive: true });
      out('hub: added the board starter files in board/ (commit them with the next sync)');
    }
    return 0;
  }
  throw new UsageError(`unknown hub action: ${action}`);
}
