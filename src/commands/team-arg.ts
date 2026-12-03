/**
 * Finds the team a command works on: `--team <dir>` if given, otherwise the nearest folder
 * at or above the current one that holds team.toml.
 */
import { resolve } from 'node:path';
import { findTeamRoot, loadTeam } from '../config/load.ts';
import type { TeamConfig } from '../config/types.ts';
import { UsageError } from '../errors.ts';

export function teamRoot(team: string | undefined, cwd = process.cwd()): string {
  const root = team ? resolve(team) : findTeamRoot(cwd);
  if (!root)
    throw new UsageError(
      'no team.toml here or above: run this in a team folder, or pass --team <dir>',
    );
  return root;
}

export function loadTeamFrom(team: string | undefined, cwd = process.cwd()): TeamConfig {
  return loadTeam(teamRoot(team, cwd));
}
