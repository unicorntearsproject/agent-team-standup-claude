/**
 * The hub health check: read-only, one line per check. Checks the checkout, the remote, the
 * sync state, agent-wiki's own integrity and lint checks, and a secret scan of the content.
 * agent-wiki's checks append to wiki/log.md; that file is put back afterwards if it was clean,
 * so a health check never leaves changes behind.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { TeamConfig } from '../config/types.ts';
import { scanPaths } from '../secrets/scan.ts';
import { Git } from './git.ts';

export interface Check {
  status: 'OK' | 'WARN' | 'FAIL';
  text: string;
}

function agentWiki(config: TeamConfig, dir: string, ...args: string[]) {
  return spawnSync(
    'npx',
    ['-y', '-p', `@agent-wiki/mcp@${config.hub.agent_wiki_version}`, 'agent-wiki', ...args],
    {
      cwd: dir,
      encoding: 'utf8',
      shell: process.platform === 'win32',
      timeout: 180_000,
    },
  );
}

function gitChecks(config: TeamConfig, git: Git, checks: Check[]): void {
  const { remote, branch } = config.hub;
  if (git.ok('fetch', '-q', remote, branch))
    checks.push({ status: 'OK', text: `remote reachable (${remote}/${branch})` });
  else
    checks.push({
      status: 'FAIL',
      text: `git fetch from ${remote} failed (credentials or network)`,
    });
  const count = (range: string) => git.run('rev-list', '--count', range).stdout.trim() || '?';
  const ahead = count(`${remote}/${branch}..HEAD`);
  const behind = count(`HEAD..${remote}/${branch}`);
  const dirty = git.lines('status', '--porcelain').length;
  if (ahead === '0' && behind === '0' && dirty === 0) {
    checks.push({
      status: 'OK',
      text: `checkout in sync (${git.text('rev-parse', '--short', 'HEAD')})`,
    });
  } else {
    checks.push({
      status: 'WARN',
      text: `checkout: ${ahead} ahead, ${behind} behind, ${dirty} uncommitted (run ats hub sync)`,
    });
  }
  const gitDir = join(git.cwd, '.git');
  if (
    ['rebase-merge', 'rebase-apply', 'MERGE_HEAD'].some((name) => existsSync(join(gitDir, name)))
  ) {
    checks.push({ status: 'FAIL', text: 'a merge or rebase is in progress in the hub checkout' });
  }
}

function wikiChecks(config: TeamConfig, git: Git, checks: Check[]): void {
  const logWasClean = git.lines('status', '--porcelain', '--', 'wiki/log.md').length === 0;
  const verify = agentWiki(config, git.cwd, 'raw-verify', '-w', '.');
  checks.push(
    verify.status === 0
      ? { status: 'OK', text: 'raw/ integrity verified' }
      : { status: 'FAIL', text: 'agent-wiki raw-verify failed' },
  );
  const lint = agentWiki(config, git.cwd, 'lint', '-w', '.', '--json');
  if (logWasClean) git.ok('checkout', '--', 'wiki/log.md');
  try {
    const issues = (JSON.parse(lint.stdout) as { issues: { severity?: string }[] }).issues;
    const serious = issues.filter(
      (issue) => String(issue.severity ?? '').toLowerCase() !== 'info',
    ).length;
    checks.push(
      serious === 0
        ? { status: 'OK', text: 'lint clean (info-level notes ignored)' }
        : { status: 'WARN', text: `lint: ${serious} warning(s) or error(s)` },
    );
  } catch {
    checks.push({ status: 'WARN', text: 'could not run agent-wiki lint' });
  }
}

/** Runs every check. `wiki: false` skips the agent-wiki checks (they need the network). */
export function hubHealth(config: TeamConfig, options: { wiki?: boolean } = {}): Check[] {
  const dir = join(config.root, config.hub.dir);
  if (!existsSync(join(dir, '.git')))
    return [{ status: 'FAIL', text: `no hub checkout at ${dir} (run ats hub clone)` }];
  const git = new Git(dir);
  const checks: Check[] = [];
  gitChecks(config, git, checks);
  if (options.wiki !== false) wikiChecks(config, git, checks);
  const targets = ['wiki', 'raw', 'board']
    .map((name) => join(dir, name))
    .filter((path) => existsSync(path));
  const scan = scanPaths(targets);
  checks.push(
    scan.findings.length === 0
      ? { status: 'OK', text: `secret scan: ${scan.files} file(s) clean` }
      : {
          status: 'FAIL',
          text: `secret scan found ${scan.findings.length} finding(s) (run ats secret-scan ${config.hub.dir})`,
        },
  );
  return checks;
}
