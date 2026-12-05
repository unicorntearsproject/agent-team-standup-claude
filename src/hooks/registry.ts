/**
 * The tab registry for the VS Code "tab per role" layout: which session ID has claimed which
 * role (`.ats/sessions.json`, git-ignored). When VS Code restores a tab, the SessionStart
 * hook looks its session ID up here and gives the tab its name back.
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { writeFileAtomic } from '../fsx.ts';
import { tryLock } from '../hub/lock.ts';
import { log } from '../log.ts';
import { STATE_DIR } from '../paths.ts';

export interface Claim {
  role: string;
  claimed: string;
}

type Registry = Record<string, Claim>;

function file(root: string): string {
  return join(root, STATE_DIR, 'sessions.json');
}

export function readRegistry(root: string): Registry {
  const path = file(root);
  if (!existsSync(path)) return {};
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as Registry;
  } catch (error) {
    log.warn(
      `ignoring unreadable ${path}: ${error instanceof Error ? error.message : String(error)}`,
    );
    return {};
  }
}

export function lookupClaim(root: string, sessionId: string): Claim | undefined {
  return readRegistry(root)[sessionId];
}

function pause(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/** Records that `sessionId` is now `role`. Waits briefly if another tab is writing. */
export function recordClaim(root: string, sessionId: string, role: string, now = new Date()): void {
  mkdirSync(dirname(file(root)), { recursive: true });
  const lockFile = `${file(root)}.lock`;
  let release = tryLock(lockFile);
  for (let attempt = 0; !release && attempt < 40; attempt++) {
    pause(25);
    release = tryLock(lockFile);
  }
  if (!release) throw new Error(`could not lock ${lockFile}`);
  try {
    const registry = readRegistry(root);
    registry[sessionId] = { role, claimed: now.toISOString() };
    writeFileAtomic(file(root), `${JSON.stringify(registry, null, 2)}\n`);
  } finally {
    release();
  }
}
