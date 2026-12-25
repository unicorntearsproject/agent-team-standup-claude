/**
 * Writes a generation plan to disk. Only files whose content changed are rewritten (each
 * atomically), and a manifest of content hashes (`.ats/manifest.json`) lets `ats doctor`
 * tell a hand-edited generated file from a stale one.
 *
 * `roles/` and `.ats/` belong to ats outright. Anything else it generates, such as the team
 * root's `.claude/`, sits where a team may keep files of its own, so such a file is written
 * only if it is missing or still exactly what ats last wrote; otherwise it is left alone and
 * reported as skipped.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { writeFileAtomic } from '../fsx.ts';
import { ROLES_DIR, STATE_DIR } from '../paths.ts';
import { VERSION } from '../version.ts';
import type { GeneratedFile } from './plan.ts';

export const MANIFEST = `${STATE_DIR}/manifest.json`;

export interface Manifest {
  version: string;
  files: Record<string, string>;
}

export function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

export function readManifest(root: string): Manifest | undefined {
  const file = join(root, MANIFEST);
  if (!existsSync(file)) return undefined;
  return JSON.parse(readFileSync(file, 'utf8')) as Manifest;
}

export interface WriteResult {
  written: string[];
  unchanged: string[];
  /** Files outside ats's own folders that someone else wrote: left alone. */
  skipped: string[];
}

/**
 * True when `path` lies outside ats's own folders and its file on disk is not one ats wrote
 * (no hash in the manifest, or a different one). `current` is the file's text, if any.
 */
export function foreignFile(
  path: string,
  current: string | undefined,
  manifest: Manifest | undefined,
): boolean {
  if (current === undefined) return false;
  if (path.startsWith(`${ROLES_DIR}/`) || path.startsWith(`${STATE_DIR}/`)) return false;
  return manifest?.files[path] !== sha256(current);
}

/** Writes `files` under `root`, merging their hashes into the manifest. */
export function writePlan(root: string, files: GeneratedFile[]): WriteResult {
  const previous = readManifest(root);
  const manifest = previous ?? { version: VERSION, files: {} };
  const result: WriteResult = { written: [], unchanged: [], skipped: [] };
  for (const file of files) {
    const target = join(root, file.path);
    const current = existsSync(target) ? readFileSync(target, 'utf8') : undefined;
    if (current !== file.content && foreignFile(file.path, current, previous)) {
      result.skipped.push(file.path);
      continue;
    }
    if (current === file.content) {
      result.unchanged.push(file.path);
    } else {
      writeFileAtomic(target, file.content);
      result.written.push(file.path);
    }
    manifest.files[file.path] = sha256(file.content);
  }
  manifest.version = VERSION;
  const sorted = Object.fromEntries(
    Object.entries(manifest.files).sort(([a], [b]) => a.localeCompare(b)),
  );
  writeFileAtomic(
    join(root, MANIFEST),
    `${JSON.stringify({ ...manifest, files: sorted }, null, 2)}\n`,
  );
  return result;
}
