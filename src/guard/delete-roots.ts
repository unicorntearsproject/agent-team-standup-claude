/**
 * A team's `[guard] delete_roots`: folders where folder deletes are allowed, besides temp
 * folders. Opt-in and empty by default.
 *
 * A delete passes only if every target resolves, symlinks followed, to a root or something
 * inside one. Roots are checked when the policy is compiled: absolute, written out plainly,
 * at least two levels deep, and never the home folder, a folder above it, or a folder
 * holding the team or one of its projects. The hook checks the home folder again at run
 * time, since it may run as a different user than `ats prepare` did.
 */
import { existsSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { posix } from 'node:path';
import type { Problems } from './validate.ts';

/** Forward slashes, a lower-cased drive letter, no trailing slash. */
function slashes(path: string): string {
  const forward = path
    .replaceAll('\\', '/')
    .replace(/^([A-Za-z]):/, (_, d: string) => `${d.toLowerCase()}:`);
  return forward.length > 1 ? forward.replace(/\/+$/, '') : forward;
}

function isAbsolute(path: string): boolean {
  return path.startsWith('/') || /^[a-z]:\//.test(path);
}

/** True when `path` is `root` or inside it. Both are normalized absolute paths. */
export function within(path: string, root: string): boolean {
  return path === root || path.startsWith(root.endsWith('/') ? root : `${root}/`);
}

/** Checks and normalizes the team's roots; problems are reported, bad roots dropped. */
export function checkRoots(raw: unknown, protect: string[], problems: Problems): string[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.some((root) => typeof root !== 'string')) {
    problems.push('delete_roots must be a list of absolute folder paths');
    return [];
  }
  const home = slashes(homedir());
  const guarded = [home, ...protect.map(slashes)];
  const roots: string[] = [];
  for (const entry of raw as string[]) {
    const root = slashes(entry.trim());
    const parts = root.split('/').filter((part) => part !== '' && !/^[a-z]:$/.test(part));
    const why = !isAbsolute(root)
      ? 'must be an absolute path'
      : /[$`%~*?[\]{}"']/.test(root)
        ? 'must be written out plainly: no variables, ~, wildcards or quotes'
        : parts.some((part) => part === '.' || part === '..')
          ? 'must not contain . or .. parts'
          : parts.length < 2
            ? 'is too broad: name a folder at least two levels deep'
            : guarded.some((path) => within(path, root))
              ? 'holds the home folder, the team or one of its projects'
              : undefined;
    if (why) problems.push(`delete_roots: "${entry}" ${why}`);
    else roots.push(root);
  }
  return [...new Set(roots)];
}

/** The real path of `path`: its deepest existing part resolved, the rest appended. */
function realPath(path: string): string {
  let existing = path;
  const rest: string[] = [];
  while (!existsSync(existing)) {
    const parent = posix.dirname(existing);
    if (parent === existing) return path;
    rest.unshift(posix.basename(existing));
    existing = parent;
  }
  try {
    return slashes(posix.join(slashes(realpathSync(existing)), ...rest));
  } catch {
    return path;
  }
}

/**
 * True when a delete target (one word of the command, as written) lies under a root.
 * Relative targets need the session's working folder. A wildcard may appear only below
 * the root, and variables, `~` and `..` never pass.
 */
export function underRoot(word: string, roots: string[], cwd: string | undefined): boolean {
  if (roots.length === 0) return false;
  let target = slashes(word.replaceAll('"', '').replaceAll("'", ''));
  if (target === '' || /[$`%~]/.test(target)) return false;
  if (target.split('/').some((part) => part === '..')) return false;
  if (!isAbsolute(target)) {
    if (!cwd || !isAbsolute(slashes(cwd))) return false;
    target = `${slashes(cwd)}/${target}`;
  }
  const wild = target.search(/[*?[{]/);
  const fixed = wild >= 0 ? target.slice(0, target.lastIndexOf('/', wild)) : target;
  if (fixed === '') return false;
  const normal = slashes(posix.normalize(fixed));
  const home = slashes(homedir());
  return roots.some((root) => {
    if (within(home, root)) return false;
    if (!within(normal, root)) return false;
    return within(realPath(normal), realPath(root));
  });
}
