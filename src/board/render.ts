/**
 * Renders the in-flight board into one self-contained `index.html`.
 *
 * The board's data is embedded as JSON inside a `<script type="application/json">` block of
 * `framework/board/template.html`. Every `<` in the JSON is written as `<`, so no value
 * can close the script block (`</script>`) or open a comment; the page script then builds
 * the page with `textContent`, never inserting data as markup. Output is deterministic for
 * a given board, `envs` and `now`.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { writeFileAtomic } from '../fsx.ts';
import type { Envs } from './envs.ts';
import { loadBoard } from './schema.ts';
import { type BoardData, resolveStages, type StageOptions } from './types.ts';

/** Where the page template lives; resolves from both `src/board/` and `dist/board/`. */
export const TEMPLATE_URL = new URL('../../framework/board/template.html', import.meta.url);

/** The marker in the template that the data replaces. */
export const DATA_MARKER = '/*BOARD_DATA*/{}';

/** Days a shipped item stays on the line. */
export const DEFAULT_SHIPPED_DAYS = 14;

/** Days after which an entry that was not updated is flagged as stale. */
export const DEFAULT_STALE_DAYS = 1;

/** Shipped items listed in "Shipped" at most. */
export const SHIPPED_LIST_LENGTH = 10;

/** Built-in label and hint of the default stages; `site.json` `stages` can override them. */
const STAGE_TEXT: Record<string, { label: string; hint: string }> = {
  proposed: { label: 'Proposed', hint: 'Waiting for a go' },
  local: { label: 'On a machine', hint: 'Built or held on one machine, not pushed' },
  dev: { label: 'Dev', hint: 'On the main branch and the dev environment' },
  staging: { label: 'Staging', hint: 'Being checked before release' },
  production: { label: 'Production', hint: 'Shipped recently' },
  parked: { label: 'Parked', hint: 'Stopped or not re-checked' },
};

/** Options of `renderBoard`. */
export interface RenderOptions extends StageOptions {
  boardDir: string;
  /** Folder to write `index.html` into. */
  out: string;
  envs?: Envs;
  /** The build time shown on the page and used for the stale flags. Default: now. */
  now?: Date;
  shippedDays?: number;
  staleDays?: number;
  /** Template override, for tests. Default: `TEMPLATE_URL`. */
  template?: string;
}

/** The stage list the page draws, with labels. */
interface PageStage {
  key: string;
  label: string;
  hint: string;
}

function pageStages(data: BoardData, options: StageOptions): PageStage[] {
  return resolveStages(options).stages.map((key) => {
    const custom = data.site.stages?.[key] ?? {};
    const builtIn = STAGE_TEXT[key] ?? {
      label: key.charAt(0).toUpperCase() + key.slice(1),
      hint: '',
    };
    return { key, label: custom.label ?? builtIn.label, hint: custom.hint ?? builtIn.hint };
  });
}

/** Serializes `value` as JSON that is safe inside an HTML `<script>` element. */
export function scriptSafeJson(value: unknown): string {
  return JSON.stringify(value)
    .replaceAll('<', '\\u003c')
    .replaceAll(' ', '\\u2028')
    .replaceAll(' ', '\\u2029');
}

/** Builds the page HTML from loaded board data. Pure: no file access. */
export function buildPage(
  template: string,
  data: BoardData,
  options: Omit<RenderOptions, 'boardDir' | 'out' | 'template'> = {},
): string {
  if (!template.includes(DATA_MARKER)) throw new Error(`the board template has no ${DATA_MARKER}`);
  const stages = resolveStages(options);
  const payload = {
    ...data,
    envs: options.envs ?? {},
    generated: (options.now ?? new Date()).toISOString().replace(/\.\d{3}Z$/, 'Z'),
    config: {
      stages: pageStages(data, options),
      done: stages.doneStage,
      parked: stages.parkedStage,
      shippedDays: options.shippedDays ?? DEFAULT_SHIPPED_DAYS,
      staleDays: options.staleDays ?? DEFAULT_STALE_DAYS,
      shippedListLength: SHIPPED_LIST_LENGTH,
    },
  };
  // split/join, not String.replace: a `$&` in the data must stay literal.
  return template.split(DATA_MARKER).join(scriptSafeJson(payload));
}

/** Validates and renders the board into `<out>/index.html`; returns the path written. */
export function renderBoard(options: RenderOptions): string {
  const data = loadBoard(options.boardDir, options);
  const template = readFileSync(options.template ?? TEMPLATE_URL, 'utf8');
  const file = resolve(join(options.out, 'index.html'));
  writeFileAtomic(file, buildPage(template, data, options));
  return file;
}
