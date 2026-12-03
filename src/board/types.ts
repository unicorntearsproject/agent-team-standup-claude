/**
 * Shapes of the in-flight board's data: one JSON file per item (`items/<slug>.json`), one per
 * person (`people/<slug>.json`) and an optional `site.json`. Validation lives in `schema.ts`;
 * these types describe a board that has passed it.
 */

/** The default lanes, in board order. `parked` is shown apart from the line. */
export const DEFAULT_STAGES: readonly string[] = [
  'proposed',
  'local',
  'dev',
  'staging',
  'production',
  'parked',
];

/** The default stage that means "shipped": items there need `shipped` (and may carry `commit`). */
export const DEFAULT_DONE_STAGE = 'production';

/** The default stage for stopped work: shown in its own list, never on the line or in waits. */
export const DEFAULT_PARKED_STAGE = 'parked';

/** Which stages a board uses and which of them have special meaning. */
export interface StageOptions {
  /** Every allowed stage, in board order. Default: `DEFAULT_STAGES`. */
  stages?: readonly string[];
  /** The stage that means shipped. Must be one of `stages`. Default: `production`. */
  doneStage?: string;
  /** The stage for stopped work, if the board has one. Default: `parked` when listed. */
  parkedStage?: string;
}

/** Stage options with every default filled in. */
export interface ResolvedStages {
  stages: readonly string[];
  doneStage: string;
  parkedStage: string | null;
}

/** One piece of work, from `items/<id>.json`. `id` is the file name without `.json`. */
export interface BoardItem {
  id: string;
  title: string;
  stage: string;
  updated: string;
  updated_by: string;
  detail?: string;
  who?: string;
  waiting_on?: string;
  bugs?: string[];
  page?: string;
  shipped?: string;
  commit?: string;
}

/** One person, from `people/<slug>.json`. A file never written has `updated: null`. */
export interface BoardPerson {
  name: string;
  updated?: string | null;
  updated_by?: string | null;
  now?: string[];
  waiting_on_them?: string[];
}

/** The page's headline and footnote, from `site.json`. */
export interface BoardSite {
  title?: string;
  notes?: string;
  /** IANA time zone the page shows dates in. Default `UTC`. */
  time_zone?: string;
  /** Optional per-stage label and hint, overriding the built-in ones. */
  stages?: Record<string, { label?: string; hint?: string }>;
}

/** Everything the page needs, as read from a board folder. */
export interface BoardData {
  site: BoardSite;
  people: BoardPerson[];
  items: BoardItem[];
}

/** Fills in the defaults of `StageOptions`. Does not check them; `validate` does. */
export function resolveStages(options: StageOptions = {}): ResolvedStages {
  const stages = options.stages ?? DEFAULT_STAGES;
  const doneStage = options.doneStage ?? DEFAULT_DONE_STAGE;
  const parkedStage =
    options.parkedStage ?? (stages.includes(DEFAULT_PARKED_STAGE) ? DEFAULT_PARKED_STAGE : null);
  return { stages, doneStage, parkedStage };
}
