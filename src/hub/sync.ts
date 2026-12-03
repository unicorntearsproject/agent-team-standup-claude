/**
 * The hub sync: commit local changes in the hub checkout, merge the remote branch, push.
 * Merges, never rebases, and never force-pushes. Safe to run from many sessions at once: a
 * lock makes overlapping runs return "busy".
 *
 * Outcomes (also the `ats hub sync` exit codes): 0 in sync or busy, 1 an error (git,
 * network, push still rejected after 3 tries), 2 a real clash in a page people write:
 * merge aborted, local commits kept, nothing pushed. The hub keeper resolves it.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { hostname } from 'node:os';
import { join } from 'node:path';
import { Git } from './git.ts';
import { tryLock } from './lock.ts';
import {
  discardRebuild,
  isAutomatic,
  keepRebuildChanges,
  takeTheirs,
  UNION,
  unionResolve,
} from './merge.ts';

export interface SyncOptions {
  dir: string;
  branch: string;
  remote: string;
  /** Rebuilds agent-wiki's generated pages in `dir`; returns false on failure. Omit to skip. */
  rebuild?: (dir: string) => boolean;
  host?: string;
}

export interface SyncResult {
  code: 0 | 1 | 2;
  message: string;
}

/** Runs agent-wiki's `wiki_admin rebuild` through npx at the pinned version. */
export function agentWikiRebuild(version: string): (dir: string) => boolean {
  return (dir) => {
    const result = spawnSync(
      'npx',
      [
        '-y',
        '-p',
        `@agent-wiki/mcp@${version}`,
        'agent-wiki',
        'call',
        'wiki_admin',
        '{"action":"rebuild"}',
        '-w',
        '.',
      ],
      { cwd: dir, encoding: 'utf8', shell: process.platform === 'win32', timeout: 120_000 },
    );
    return result.status === 0 && result.stdout.includes('"ok":true');
  };
}

function commitLocal(git: Git, host: string): void {
  git.text('add', '-A');
  if (git.ok('diff', '--cached', '--quiet')) return;
  const names = git.lines('diff', '--cached', '--name-only');
  git.text(
    'commit',
    '-q',
    '-m',
    `hub: sync ${names.length} file(s) from ${host}`,
    '-m',
    names.slice(0, 20).join('\n'),
  );
}

/** Merges `upstream`; returns undefined when merged, or a failure result. */
function merge(
  git: Git,
  upstream: string,
  options: SyncOptions,
  host: string,
  notes: string[],
): SyncResult | undefined {
  if (git.ok('merge', '-q', '--no-edit', '-m', `hub: merge ${upstream} into ${host}`, upstream))
    return undefined;
  const unmerged = git.lines('diff', '--name-only', '--diff-filter=U');
  if (unmerged.length === 0) {
    git.ok('merge', '--abort');
    return {
      code: 1,
      message: `merge of ${upstream} failed without a clash; nothing pushed, try again`,
    };
  }
  const people = unmerged.filter((path) => !isAutomatic(path));
  if (people.length > 0) {
    git.ok('merge', '--abort');
    return {
      code: 2,
      message: `CONFLICT merging ${upstream} in: ${people.join(' ')}; merge aborted, local commits kept, nothing pushed`,
    };
  }
  let generated = false;
  for (const path of unmerged) {
    if (UNION.test(path)) unionResolve(git, path);
    else {
      takeTheirs(git, path);
      generated = true;
    }
  }
  if (!git.ok('commit', '-q', '--no-edit')) {
    git.ok('merge', '--abort');
    return { code: 1, message: 'could not commit the merge' };
  }
  if (generated && options.rebuild) {
    if (options.rebuild(options.dir)) {
      if (keepRebuildChanges(git)) {
        git.text('commit', '-q', '-m', `hub: rebuild indexes after merging ${upstream} on ${host}`);
      }
    } else {
      discardRebuild(git);
      notes.push("WARNING: index rebuild failed; indexes are the remote's until the next rebuild");
    }
  }
  return undefined;
}

/** Syncs the hub checkout. Never throws for git failures: they come back as code 1. */
export function syncHub(options: SyncOptions): SyncResult {
  const git = new Git(options.dir);
  const gitDir = join(options.dir, '.git');
  if (!existsSync(gitDir)) return { code: 1, message: `no git checkout at ${options.dir}` };
  const release = tryLock(join(gitDir, 'ats-hub-sync.lock'));
  if (!release) return { code: 0, message: 'another sync is running' };
  try {
    if (
      ['rebase-merge', 'rebase-apply', 'MERGE_HEAD'].some((name) => existsSync(join(gitDir, name)))
    ) {
      return {
        code: 2,
        message: `a rebase or merge is in progress in ${options.dir}; resolve it first`,
      };
    }
    const host = options.host ?? hostname();
    const upstream = `${options.remote}/${options.branch}`;
    const notes: string[] = [];
    commitLocal(git, host);
    for (let attempt = 1; attempt <= 3; attempt++) {
      if (!git.ok('fetch', '-q', options.remote, options.branch))
        return { code: 1, message: 'fetch failed' };
      if (!git.ok('merge-base', '--is-ancestor', upstream, 'HEAD')) {
        const failed = merge(git, upstream, options, host, notes);
        if (failed) return failed;
      }
      if (git.text('rev-list', `${upstream}..HEAD`) === '') break;
      if (git.ok('push', '-q', options.remote, `HEAD:${options.branch}`)) break;
      if (attempt === 3) return { code: 1, message: 'push failed after 3 tries' };
    }
    const head = git.text('rev-parse', '--short', 'HEAD');
    return {
      code: 0,
      message: `in sync at ${head}${notes.length > 0 ? ` (${notes.join('; ')})` : ''}`,
    };
  } catch (error) {
    return { code: 1, message: error instanceof Error ? error.message : String(error) };
  } finally {
    release();
  }
}
