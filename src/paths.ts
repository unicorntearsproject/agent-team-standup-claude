/**
 * Where things are. The framework folder is found relative to this module, which sits one
 * level below the package root both as `src/paths.ts` (tests, development) and as
 * `dist/paths.js` (installed), so the same code works in both.
 */

import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The package root: the folder holding package.json, framework/ and dist/. */
export const PACKAGE_ROOT = fileURLToPath(new URL('..', import.meta.url));

/** The catalog the generator renders from. */
export const FRAMEWORK_DIR = join(PACKAGE_ROOT, 'framework');

/** The CLI entry point that generated hooks call. Points at the built file. */
export const CLI_ENTRY = join(PACKAGE_ROOT, 'dist', 'cli.js');

/** The team's file names, relative to the team root. */
export const TEAM_FILE = 'team.toml';
export const ROLES_DIR = 'roles';
export const STATE_DIR = '.ats';
/** The team root's own Claude folder, generated so a session opened at the root works. */
export const ROOT_CLAUDE_DIR = '.claude';
export const OVERRIDES_DIR = 'overrides';
