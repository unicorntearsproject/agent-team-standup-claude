/**
 * The core pack's folder-delete check. Folder deletes are blocked outright because shell
 * and Windows path translation can turn a harmless-looking delete into a disaster. The one
 * exception is an agent removing its own temporary work under a temp folder, with the path
 * written out literally: no variables, `..`, `%VAR%` or top-level wildcards.
 *
 * This is code rather than a pattern in `policy.toml` because it has to look at each path
 * word of each piece of a compound command, not just match the text. It works on the
 * lower-cased command and errs on the side of blocking: text that only mentions
 * `rm -rf` (in a grep, say) is blocked too.
 */

/** `rm -r`, `Remove-Item -Recurse`, `rmdir /s` and `find -delete`, and what follows each. */
const DELETES: { test: RegExp; strip: RegExp; find?: true }[] = [
  {
    test: /(^|[^a-z0-9_.-])rm(\s+-[a-z-]+)*\s+(-[a-z]*r|--recursive)/,
    strip: /^(.*[^a-z0-9_.-])?rm\s+/,
  },
  {
    test: /(^|[^a-z0-9_.-])(remove-item|ri)\s.*-r(e|ec|ecu|ecur|ecurs|ecurse)?([\s:]|$)/,
    strip: /^(.*[^a-z0-9_.-])?(remove-item|ri)\s+/,
  },
  {
    test: /(^|[^a-z0-9_.-])(rmdir|rd|del|erase)\s.*(\/s|-r)(\s|$)/,
    strip: /^(.*[^a-z0-9_.-])?(rmdir|rd|del|erase)\s+/,
  },
  {
    test: /(^|[^a-z0-9_.-])find\s.*(-delete|-exec\s+(\/bin\/)?rm)/,
    strip: /^(.*[^a-z0-9_.-])?find\s+/,
    find: true,
  },
];

const TEMP_ROOT =
  /^((c:|\/c|\/mnt\/c)?\/users\/[^/]+\/appdata\/local\/temp|\/tmp|\/var\/tmp)\/[^/*?[]+(\/|$)/;

/** Options that take a value (skip both), and switches (skip one), in the delete commands. */
const VALUE_OPTIONS = new Set(['-erroraction', '-ea', '-include', '-exclude', '-filter']);
const SWITCHES = new Set(['/s', '/q', '/f']);

/** True for a literal path below a temp folder, in any of its Windows or POSIX spellings. */
export function isTempPath(word: string): boolean {
  let path = word.replaceAll('\\', '/').replaceAll('"', '').replaceAll("'", '');
  if (path.endsWith(')')) path = path.slice(0, -1);
  if (path === '' || /\.\.|[$`%]/.test(path)) return false;
  return TEMP_ROOT.test(path);
}

function words(rest: string): string[] {
  return rest.split(/\s+/).filter((word) => word !== '');
}

/** Every path word after a delete command is a temp path, and there is at least one. */
function allTemp(rest: string): boolean {
  let count = 0;
  let skip = false;
  for (const word of words(rest)) {
    if (skip) {
      skip = false;
      continue;
    }
    if (VALUE_OPTIONS.has(word)) {
      skip = true;
      continue;
    }
    if (word.startsWith('-') || SWITCHES.has(word)) continue;
    if (!isTempPath(word)) return false;
    count++;
  }
  return count > 0;
}

/** The start paths of a `find`, up to its first option or expression, are all temp paths. */
function findAllTemp(rest: string): boolean {
  let count = 0;
  for (const word of words(rest)) {
    if (word.startsWith('-') || word === '(' || word === '\\(' || word === '!') break;
    if (!isTempPath(word)) return false;
    count++;
  }
  return count > 0;
}

/**
 * True when any piece of the (lower-cased) command deletes a folder that isn't a literal
 * temp path. Pieces are split on `&&`, `||`, `;` and `|`, ignoring quotes, so
 * `bash -c "cd x; rm -r y"` is checked too.
 */
export function deletesFolder(lowerCommand: string): boolean {
  for (const segment of lowerCommand.split(/&&|\|\||;|\||\n/)) {
    for (const del of DELETES) {
      if (!del.test.test(segment)) continue;
      const rest = segment.replace(del.strip, '');
      if (!(del.find ? findAllTemp(rest) : allTemp(rest))) return true;
    }
  }
  return false;
}
