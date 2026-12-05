/**
 * Loads a team: finds team.toml, merges it over framework/defaults.toml and validates it.
 * Every problem in the file is reported together through `ConfigError`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parse } from 'smol-toml';
import { ConfigError } from '../errors.ts';
import { FRAMEWORK_DIR, TEAM_FILE } from '../paths.ts';
import { deepMerge, isTable, Reader, type Table } from './merge.ts';
import { readSections } from './sections.ts';
import type { TeamConfig } from './types.ts';

const TOP_LEVEL = [
  'team',
  'projects',
  'roles',
  'tiers',
  'agents',
  'subagents',
  'conventions',
  'launch',
  'hub',
  'board',
  'infra',
  'guard',
  'people',
  'mcp',
];

/** Walks up from `start` to the folder holding team.toml, or returns undefined. */
export function findTeamRoot(start: string): string | undefined {
  let dir = resolve(start);
  for (;;) {
    if (existsSync(join(dir, TEAM_FILE))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

export function readToml(file: string): Table {
  try {
    return parse(readFileSync(file, 'utf8')) as Table;
  } catch (error) {
    throw new ConfigError(file, [error instanceof Error ? error.message : String(error)]);
  }
}

/** The framework defaults as a raw table. */
export function frameworkDefaults(): Table {
  return readToml(join(FRAMEWORK_DIR, 'defaults.toml'));
}

/** Loads and validates the team whose root is `root`. */
export function loadTeam(root: string): TeamConfig {
  const file = join(root, TEAM_FILE);
  const raw = readToml(file);
  return buildTeam(resolve(root), raw, file);
}

/** Validates a raw team table (already parsed) over the defaults. Exposed for tests and init. */
export function buildTeam(root: string, teamRaw: Table, file = TEAM_FILE): TeamConfig {
  const reader = new Reader();
  reader.known(teamRaw, 'team.toml', TOP_LEVEL);
  const merged = deepMerge(frameworkDefaults(), teamRaw);
  const config = readSections(reader, root, merged);
  if (!isTable(teamRaw.team))
    reader.problems.push('team.toml needs a [team] table with name and prefix');
  if (reader.problems.length > 0) throw new ConfigError(file, reader.problems);
  return config;
}
