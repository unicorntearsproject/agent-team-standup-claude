/**
 * The tiny template language used by the framework catalog.
 *
 * - `{{path.to.value}}` inserts a value from the context (arrays are joined with ", ").
 * - `{{role:<id>}}` inserts a backticked session name: the role's own when it is on the
 *   team, otherwise its fallback chain's first enabled role (the Strategist at worst).
 * - `{{#if <cond>}}…{{else}}…{{/if}}` keeps a block when the condition is truthy. Blocks
 *   nest. A tag alone on its line takes its line break with it, so conditionals never
 *   leave blank lines behind.
 *
 * Unknown values and unknown roles are errors, so a typo in the catalog fails `ats prepare`
 * (and the catalog tests) instead of shipping literal braces to agents.
 */

export interface TemplateContext {
  values: Record<string, unknown>;
  /** Returns the session name for a role id (already resolved through fallbacks). */
  roleName(id: string): string;
  /** Returns whether a condition holds, e.g. `role.qa`, `hub`, `board_aws`. */
  condition(name: string): boolean;
}

const TAG = /\{\{(#if [^}]+|else|\/if|[^}#/][^}]*)\}\}/g;

function lookup(values: Record<string, unknown>, path: string): unknown {
  if (Object.hasOwn(values, path)) return values[path];
  let current: unknown = values;
  for (const key of path.split('.')) {
    if (current === null || typeof current !== 'object' || !(key in current)) return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

function format(value: unknown): string {
  if (Array.isArray(value)) return value.map(String).join(', ');
  return String(value);
}

/** Renders `text` with `context`. `source` names the file in error messages. */
export function renderTemplate(
  text: string,
  context: TemplateContext,
  source = 'template',
): string {
  let output = '';
  let cursor = 0;
  const stack: { keep: boolean; sawElse: boolean }[] = [];
  const keeping = () => stack.every((frame) => frame.keep);

  for (const match of text.matchAll(TAG)) {
    const start = match.index;
    let end = start + match[0].length;
    const tag = (match[1] ?? '').trim();
    const isBlock = tag.startsWith('#if ') || tag === 'else' || tag === '/if';
    const alone =
      isBlock && isLineStart(text, start) && (text[end] === '\n' || end === text.length);
    let chunk = text.slice(cursor, start);
    if (alone) chunk = chunk.replace(/[ \t]*$/, '');
    if (keeping()) output += chunk;
    if (alone && text[end] === '\n') end += 1;
    cursor = end;

    if (tag.startsWith('#if ')) {
      stack.push({ keep: context.condition(tag.slice(4).trim()), sawElse: false });
    } else if (tag === 'else') {
      const frame = stack.at(-1);
      if (!frame || frame.sawElse) throw new Error(`${source}: {{else}} without {{#if}}`);
      frame.keep = !frame.keep;
      frame.sawElse = true;
    } else if (tag === '/if') {
      if (!stack.pop()) throw new Error(`${source}: {{/if}} without {{#if}}`);
    } else if (keeping()) {
      output += renderValue(tag, context, source);
    }
  }
  if (stack.length > 0) throw new Error(`${source}: {{#if}} is never closed`);
  output += text.slice(cursor);
  return output;
}

function isLineStart(text: string, index: number): boolean {
  const lineStart = text.lastIndexOf('\n', index - 1) + 1;
  return text.slice(lineStart, index).trim() === '';
}

function renderValue(tag: string, context: TemplateContext, source: string): string {
  if (tag.startsWith('role:')) return `\`${context.roleName(tag.slice(5).trim())}\``;
  const value = lookup(context.values, tag);
  if (value === undefined) throw new Error(`${source}: unknown value {{${tag}}}`);
  return format(value);
}
