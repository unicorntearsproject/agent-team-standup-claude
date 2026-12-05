/**
 * The core pack's folder-delete check. Folder deletes are blocked outright because shell
 * and Windows path translation can turn a harmless-looking delete into a disaster. The
 * exceptions, each written out so the guard can check it:
 * - an agent's own temporary work under a temp folder, with the path written literally:
 *   no variables, `..`, `%VAR%` or top-level wildcards;
 * - a quoted variable that the same command set from `mktemp -d` in a temp folder (or a
 *   delete root) and never reassigned;
 * - targets under one of the team's `[guard] delete_roots` (see delete-roots.ts);
 * - `git rm -r` without a force flag: it only removes tracked, unmodified files, which git
 *   can restore.
 *
 * This is code rather than a pattern in `policy.toml` because it has to look at each path
 * word of each piece of a compound command, not just match the text. It errs on the side
 * of blocking: text that only mentions `rm -rf` (in a grep, say) is blocked too.
 */
import { underRoot } from './delete-roots.ts';
import { mktempVariables, quotedVariable } from './mktemp.ts';

/** What the check needs besides the command. */
export interface DeleteContext {
  /** The team's delete roots, normalized (empty: none). */
  roots: string[];
  /** The session's working folder, for relative targets. */
  cwd?: string;
  /** The hook's TMPDIR, which `mktemp -d` uses when given no folder. */
  tmpdir?: string;
}

/** `rm -r`, `Remove-Item -Recurse`, `rmdir /s` and `find -delete`, and what follows each. */
const DELETES: { test: RegExp; strip: RegExp; find?: true }[] = [
  {
    test: /(^|[^a-z0-9_.-])rm(\s+-[a-z-]+)*\s+(-[a-z]*r|--recursive)/i,
    strip: /^(.*[^a-z0-9_.-])?rm\s+/i,
  },
  {
    test: /(^|[^a-z0-9_.-])(remove-item|ri)\s.*-r(e|ec|ecu|ecur|ecurs|ecurse)?([\s:]|$)/i,
    strip: /^(.*[^a-z0-9_.-])?(remove-item|ri)\s+/i,
  },
  {
    test: /(^|[^a-z0-9_.-])(rmdir|rd|del|erase)\s.*(\/s|-r)(\s|$)/i,
    strip: /^(.*[^a-z0-9_.-])?(rmdir|rd|del|erase)\s+/i,
  },
  {
    test: /(^|[^a-z0-9_.-])find\s.*(-delete|-exec\s+(\/bin\/)?rm)/i,
    strip: /^(.*[^a-z0-9_.-])?find\s+/i,
    find: true,
  },
];

const TEMP_ROOT =
  /^((c:|\/c|\/mnt\/c)?\/users\/[^/]+\/appdata\/local\/temp|\/tmp|\/var\/tmp)\/[^/*?[]+(\/|$)/;

/** Options that take a value (skip both), and switches (skip one), in the delete commands. */
const VALUE_OPTIONS = new Set(['-erroraction', '-ea', '-include', '-exclude', '-filter']);
const SWITCHES = new Set(['/s', '/q', '/f']);

/** `git [-C dir|-c k=v|--opt] rm <options>`: the options decide whether it may discard work. */
const GIT_RM =
  /(^|[^a-z0-9_.-])git((\s+-[cC]\s+\S+)|(\s+--[a-z-]+(=\S+)?))*\s+rm((\s+-[a-z-]+)*)/gi;

/** True for a literal path below a temp folder, in any of its Windows or POSIX spellings. */
export function isTempPath(word: string): boolean {
  let path = word.replaceAll('\\', '/').replaceAll('"', '').replaceAll("'", '').toLowerCase();
  if (path.endsWith(')')) path = path.slice(0, -1);
  if (path === '' || /\.\.|[$`%]/.test(path)) return false;
  return TEMP_ROOT.test(path);
}

/** `git rm -r` without -f or --force becomes harmless text; a forced one is left to block. */
function withoutSafeGitRm(segment: string): string {
  return segment.replace(GIT_RM, (match, _lead, _a, _b, _c, _d, options: string) => {
    const forced = (options ?? '')
      .split(/\s+/)
      .some((option) => option === '--force' || /^-[a-z]*f/i.test(option));
    return forced ? match : match.replace(/rm((\s+-[a-z-]+)*)$/i, 'git-remove$1');
  });
}

/** Cuts the targets at the quote that closes one opened before the delete (`trap '…' EXIT`). */
function targetsOnly(prefix: string, rest: string): string {
  for (const quote of ["'", '"']) {
    if (prefix.split(quote).length % 2 === 0) {
      const end = rest.indexOf(quote);
      if (end >= 0) return rest.slice(0, end);
    }
  }
  return rest;
}

function words(rest: string): string[] {
  return rest.split(/\s+/).filter((word) => word !== '');
}

function allowedTarget(word: string, ctx: DeleteContext, temps: Set<string>): boolean {
  return isTempPath(word) || quotedVariable(word, temps) || underRoot(word, ctx.roots, ctx.cwd);
}

/** Every path word after a delete command is allowed, and there is at least one. */
function allAllowed(rest: string, ctx: DeleteContext, temps: Set<string>): boolean {
  let count = 0;
  let skip = false;
  for (const word of words(rest)) {
    const lower = word.toLowerCase();
    if (skip) {
      skip = false;
      continue;
    }
    if (VALUE_OPTIONS.has(lower)) {
      skip = true;
      continue;
    }
    if (word.startsWith('-') || SWITCHES.has(lower)) continue;
    if (!allowedTarget(word, ctx, temps)) return false;
    count++;
  }
  return count > 0;
}

/** The start paths of a `find`, up to its first option or expression, are all allowed. */
function findAllowed(rest: string, ctx: DeleteContext, temps: Set<string>): boolean {
  let count = 0;
  for (const word of words(rest)) {
    if (word.startsWith('-') || word === '(' || word === '\\(' || word === '!') break;
    if (!allowedTarget(word, ctx, temps)) return false;
    count++;
  }
  return count > 0;
}

/**
 * True when any piece of the command deletes a folder it isn't allowed to. Pieces are split
 * on `&&`, `||`, `;` and `|`, ignoring quotes, so `bash -c "cd x; rm -r y"` is checked too.
 */
export function deletesFolder(command: string, ctx: DeleteContext = { roots: [] }): boolean {
  const temps = mktempVariables(command, ctx);
  for (const raw of command.split(/&&|\|\||;|\||\n/)) {
    const segment = withoutSafeGitRm(raw);
    for (const del of DELETES) {
      if (!del.test.test(segment)) continue;
      const after = segment.replace(del.strip, '');
      const rest = targetsOnly(segment.slice(0, segment.length - after.length), after);
      if (!(del.find ? findAllowed(rest, ctx, temps) : allAllowed(rest, ctx, temps))) return true;
    }
  }
  return false;
}
