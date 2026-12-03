/**
 * Resolving a clashed hub merge. Clashes only in files agent-wiki generates are settled
 * without a person:
 *
 * - generated indexes (`wiki/index.md`, `wiki/<topic>/index.md`, `wiki/timeline.md`) take the
 *   remote's copy and are rebuilt afterwards so they list pages from both sides;
 * - append-only logs (`wiki/log.md`, `HUB-LOG.md`) keep both sides' lines (a union merge).
 *
 * A clash in any page people write is never resolved automatically.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Git } from './git.ts';

export const GENERATED = /^wiki\/(.+\/)?index\.md$|^wiki\/timeline\.md$/;
export const UNION = /^wiki\/log\.md$|^HUB-LOG\.md$/;
/** Front-matter lines agent-wiki's rebuild restamps; a change of only these is put back. */
const RESTAMP = /^[+-](updated|created|legacyUnsupported):|^[+-]$/;

export function isAutomatic(path: string): boolean {
  return GENERATED.test(path) || UNION.test(path);
}

function stage(git: Git, n: number, path: string): string | undefined {
  const result = git.run('show', `:${n}:${path}`);
  return result.code === 0 ? result.stdout : undefined;
}

/** Union-merges one conflicted append-only file and stages it. */
export function unionResolve(git: Git, path: string): void {
  const ours = stage(git, 2, path);
  const theirs = stage(git, 3, path);
  if (ours === undefined || theirs === undefined) {
    // Deleted on one side: keep the side that still has it.
    if (!git.ok('checkout', '--theirs', '--', path)) git.ok('checkout', '--ours', '--', path);
    git.ok('add', '--', path);
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), 'ats-union-'));
  try {
    const files = { base: join(dir, 'base'), ours: join(dir, 'ours'), theirs: join(dir, 'theirs') };
    writeFileSync(files.base, stage(git, 1, path) ?? '');
    writeFileSync(files.ours, ours);
    writeFileSync(files.theirs, theirs);
    const merged = git.run('merge-file', '-p', '--union', files.ours, files.base, files.theirs);
    writeFileSync(join(git.cwd, path), merged.stdout);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  git.ok('add', '--', path);
}

/** Takes the remote's copy of a generated file (or its deletion) and stages it. */
export function takeTheirs(git: Git, path: string): void {
  if (!git.ok('checkout', '--theirs', '--', path)) git.ok('rm', '-q', '--', path);
  git.ok('add', '--', path);
}

/**
 * After a rebuild: keep its changes to generated and log files; put back pages it only
 * restamped. Returns true if anything was staged.
 */
export function keepRebuildChanges(git: Git): boolean {
  for (const path of git.lines('diff', '--name-only')) {
    if (isAutomatic(path)) {
      git.ok('add', '--', path);
      continue;
    }
    const changes = git
      .text('diff', '-U0', '--', path)
      .split('\n')
      .filter((line) => /^[+-]/.test(line) && !/^(\+\+\+|---) /.test(line));
    if (changes.every((line) => RESTAMP.test(line))) git.ok('checkout', '--', path);
  }
  return !git.ok('diff', '--cached', '--quiet');
}

/** Puts back every unstaged change to generated and log files (a failed rebuild). */
export function discardRebuild(git: Git): void {
  for (const path of git.lines('diff', '--name-only'))
    if (isAutomatic(path)) git.ok('checkout', '--', path);
}
