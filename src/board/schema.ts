/**
 * Validation and loading of an in-flight board folder.
 *
 * `validate` reports every problem in every file, not just the first, so an agent can fix a
 * board in one pass. `loadBoard` validates and then reads the folder into `BoardData`,
 * throwing `ConfigError` (which carries the full problem list) when anything is wrong.
 * Files are read in sorted order so the result is deterministic.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ConfigError } from '../errors.ts';
import {
  type BoardData,
  type BoardItem,
  type BoardPerson,
  type BoardSite,
  type ResolvedStages,
  resolveStages,
  type StageOptions,
} from './types.ts';

const SLUG = /^[a-z0-9][a-z0-9-]{0,60}\.json$/;
const STAGE_NAME = /^[a-z][a-z0-9-]{0,30}$/;
const ISO_TIME =
  /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;

type Json = Record<string, unknown>;

/** True when `value` is an ISO 8601 date or date-time such as `2026-12-01T18:31:00Z`. */
export function isIsoTime(value: unknown): boolean {
  return typeof value === 'string' && ISO_TIME.test(value) && !Number.isNaN(Date.parse(value));
}

function isStringList(value: unknown): boolean {
  return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
}

function readJson(file: string): { value?: Json; error?: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    return { error: `not valid JSON (${error instanceof Error ? error.message : String(error)})` };
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { error: 'must be a JSON object' };
  }
  return { value: parsed as Json };
}

function checkStages(stages: ResolvedStages): string[] {
  const problems: string[] = [];
  if (stages.stages.length === 0) problems.push('stages: at least one stage is required');
  for (const stage of stages.stages) {
    if (!STAGE_NAME.test(stage)) problems.push(`stages: '${stage}' is not lowercase-with-hyphens`);
  }
  if (new Set(stages.stages).size !== stages.stages.length) problems.push('stages: duplicates');
  if (!stages.stages.includes(stages.doneStage)) {
    problems.push(`stages: the done stage '${stages.doneStage}' is not one of the stages`);
  }
  if (stages.parkedStage !== null && !stages.stages.includes(stages.parkedStage)) {
    problems.push(`stages: the parked stage '${stages.parkedStage}' is not one of the stages`);
  }
  return problems;
}

function checkOptionalStrings(path: string, value: Json, keys: readonly string[]): string[] {
  return keys
    .filter((key) => value[key] !== undefined && value[key] !== null)
    .filter((key) => typeof value[key] !== 'string')
    .map((key) => `${path}: '${key}' must be a string`);
}

function checkItem(path: string, item: Json, stages: ResolvedStages): string[] {
  const problems: string[] = [];
  for (const key of ['title', 'stage', 'updated', 'updated_by']) {
    if (typeof item[key] !== 'string' || item[key] === '')
      problems.push(`${path}: '${key}' is required`);
  }
  problems.push(
    ...checkOptionalStrings(path, item, ['detail', 'who', 'waiting_on', 'page', 'commit']),
  );
  if (typeof item.updated === 'string' && item.updated !== '' && !isIsoTime(item.updated)) {
    problems.push(`${path}: 'updated' must be an ISO time like 2026-12-01T18:31:00Z`);
  }
  if (typeof item.stage === 'string' && item.stage !== '' && !stages.stages.includes(item.stage)) {
    problems.push(`${path}: stage must be one of ${stages.stages.join(', ')}`);
  }
  if (item.stage === stages.doneStage && !item.shipped) {
    problems.push(
      `${path}: a ${stages.doneStage} item needs 'shipped' (a date) and may add 'commit'`,
    );
  }
  if (item.shipped !== undefined && item.shipped !== null && !isIsoTime(item.shipped)) {
    problems.push(`${path}: 'shipped' must be an ISO date like 2026-12-01`);
  }
  if (item.bugs !== undefined && !isStringList(item.bugs)) {
    problems.push(`${path}: 'bugs' must be a list of strings like ["bug-12"]`);
  }
  return problems;
}

function checkPerson(path: string, person: Json): string[] {
  const problems: string[] = [];
  if (typeof person.name !== 'string' || person.name === '')
    problems.push(`${path}: 'name' is required`);
  problems.push(...checkOptionalStrings(path, person, ['updated_by']));
  if (person.updated !== undefined && person.updated !== null && !isIsoTime(person.updated)) {
    problems.push(`${path}: 'updated' must be an ISO time like 2026-12-01T18:31:00Z, or null`);
  }
  for (const key of ['now', 'waiting_on_them']) {
    if (person[key] !== undefined && !isStringList(person[key])) {
      problems.push(`${path}: '${key}' must be a list of short lines`);
    }
  }
  return problems;
}

function checkSite(boardDir: string): string[] {
  const file = join(boardDir, 'site.json');
  if (!existsSync(file)) return [];
  const { value, error } = readJson(file);
  if (!value) return [`site.json: ${error}`];
  const problems = checkOptionalStrings('site.json', value, ['title', 'notes', 'time_zone']);
  if (typeof value.time_zone === 'string') {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: value.time_zone });
    } catch {
      problems.push(`site.json: 'time_zone' '${value.time_zone}' is not an IANA time zone`);
    }
  }
  if (value.stages !== undefined && (typeof value.stages !== 'object' || value.stages === null)) {
    problems.push(`site.json: 'stages' must be an object of { "label", "hint" } per stage`);
  }
  return problems;
}

/** Board files in `dir`, sorted; dotfiles (such as `.gitkeep`) are ignored. */
function listFiles(dir: string): string[] {
  return readdirSync(dir)
    .filter((name) => !name.startsWith('.'))
    .sort();
}

function checkFolder(boardDir: string, sub: 'items' | 'people', stages: ResolvedStages): string[] {
  const dir = join(boardDir, sub);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return [`missing folder ${sub}/`];
  const problems: string[] = [];
  for (const name of listFiles(dir)) {
    const path = `${sub}/${name}`;
    if (!SLUG.test(name)) {
      problems.push(`${path}: file names are lowercase-with-hyphens .json`);
      continue;
    }
    const { value, error } = readJson(join(dir, name));
    if (!value) {
      problems.push(`${path}: ${error}`);
      continue;
    }
    problems.push(...(sub === 'items' ? checkItem(path, value, stages) : checkPerson(path, value)));
  }
  return problems;
}

/**
 * Checks a board folder and returns every problem found (empty when the board is valid).
 * Stages are configurable; the done stage requires `shipped` on its items.
 */
export function validate(boardDir: string, options: StageOptions = {}): string[] {
  const stages = resolveStages(options);
  const stageProblems = checkStages(stages);
  if (!existsSync(boardDir)) return [...stageProblems, `missing board folder ${boardDir}`];
  return [
    ...stageProblems,
    ...checkSite(boardDir),
    ...checkFolder(boardDir, 'people', stages),
    ...checkFolder(boardDir, 'items', stages),
  ];
}

function readValid(file: string): Json {
  return JSON.parse(readFileSync(file, 'utf8')) as Json;
}

/** Validates `boardDir` and reads it. Throws `ConfigError` listing every problem. */
export function loadBoard(boardDir: string, options: StageOptions = {}): BoardData {
  const problems = validate(boardDir, options);
  if (problems.length > 0) throw new ConfigError(boardDir, problems);
  const siteFile = join(boardDir, 'site.json');
  const site = (existsSync(siteFile) ? readValid(siteFile) : {}) as BoardSite;
  const peopleDir = join(boardDir, 'people');
  const itemsDir = join(boardDir, 'items');
  const people = listFiles(peopleDir).map((name) => readValid(join(peopleDir, name)) as unknown);
  const items = listFiles(itemsDir).map(
    (name) => ({ ...readValid(join(itemsDir, name)), id: name.slice(0, -5) }) as unknown,
  );
  return { site, people: people as BoardPerson[], items: items as BoardItem[] };
}
