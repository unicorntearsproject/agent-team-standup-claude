/**
 * Variables a command sets from `mktemp -d`, for the folder-delete check: the common
 * `d=$(mktemp -d); trap 'rm -rf "$d"' EXIT` cleans up a folder the command just made.
 *
 * A variable counts only if every assignment to it in the command is a `mktemp -d` whose
 * folder is a temp folder or a delete root, the command never reassigns it another way
 * (`read`, `for`, a plain `=`) and never sets TMPDIR itself. With no folder given, mktemp
 * uses TMPDIR, so the hook's own TMPDIR must qualify (unset means /tmp).
 */
import { underRoot } from './delete-roots.ts';
import type { DeleteContext } from './folders.ts';

const ASSIGN =
  /(?:^|[\s;&|(])(?:(?:local|export|readonly|declare)\s+)?([A-Za-z_][A-Za-z0-9_]*)\+?=/g;
const MKTEMP =
  /(?:^|[\s;&|(])(?:(?:local|export|readonly|declare)\s+)?([A-Za-z_][A-Za-z0-9_]*)="?\$\(\s*mktemp((?:\s+[^\s)]+)*)\s*\)"?/g;

function isTempFolder(folder: string, ctx: DeleteContext): boolean {
  const path = folder.replaceAll('"', '').replaceAll("'", '');
  if (/[$`%~]/.test(path) || path.split('/').includes('..')) return false;
  if (/^(\/tmp|\/var\/tmp)(\/|$)/.test(path)) return true;
  return underRoot(path, ctx.roots, undefined);
}

/** The folder a `mktemp` call creates its directory in, or undefined if it isn't `-d`. */
function mktempFolder(args: string[], ctx: DeleteContext): string | undefined {
  let directory = false;
  let folder: string | undefined;
  let template: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    if (arg === '-d' || arg === '--directory') directory = true;
    else if (arg === '-p' || arg === '--tmpdir') folder = args[++i];
    else if (arg.startsWith('--tmpdir=')) folder = arg.slice(9);
    else if (/^-[a-z]+$/i.test(arg)) directory ||= arg.includes('d');
    else if (!arg.startsWith('-')) template = arg;
  }
  if (!directory) return undefined;
  if (folder !== undefined) return folder;
  if (template?.includes('/')) return template.slice(0, template.lastIndexOf('/')) || '/';
  return ctx.tmpdir || '/tmp';
}

/** The names of the variables the command set from a qualifying `mktemp -d`. */
export function mktempVariables(command: string, ctx: DeleteContext): Set<string> {
  const names = new Set<string>();
  if (/(^|[^A-Za-z0-9_])TMPDIR=/.test(command)) return names;
  const good = new Map<string, number>();
  for (const match of command.matchAll(MKTEMP)) {
    const name = match[1] ?? '';
    const folder = mktempFolder((match[2] ?? '').trim().split(/\s+/).filter(Boolean), ctx);
    const ok = folder !== undefined && isTempFolder(folder, ctx);
    good.set(name, ok && good.get(name) !== -1 ? (good.get(name) ?? 0) + 1 : -1);
  }
  const assigned = new Map<string, number>();
  for (const match of command.matchAll(ASSIGN)) {
    const name = match[1] ?? '';
    assigned.set(name, (assigned.get(name) ?? 0) + 1);
  }
  for (const [name, count] of good) {
    const rebound = new RegExp(`\\b(read|for)\\s+(-\\S+\\s+)*${name}\\b`).test(command);
    if (count > 0 && assigned.get(name) === count && !rebound) names.add(name);
  }
  return names;
}

/** A target written as a quoted `"$name"` or `"${name}/sub"` for one of those variables. */
export function quotedVariable(word: string, names: Set<string>): boolean {
  if (!word.includes('"')) return false;
  const bare = word.replaceAll('"', '').replaceAll("'", '');
  const match = /^\$(?:\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Za-z_][A-Za-z0-9_]*))(\/[^$`%]*)?$/.exec(
    bare,
  );
  if (!match) return false;
  const sub = match[3] ?? '';
  return names.has(match[1] ?? match[2] ?? '') && !sub.split('/').includes('..');
}
