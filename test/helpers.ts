/** Shared test helpers: temporary team folders built from the example team or inline TOML. */
import { cpSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const EXAMPLE_TEAM = new URL('../examples/acme-team/', import.meta.url);

/** A fresh copy of the example team in a temp folder; returns its root. */
export function exampleTeam(): string {
  const root = join(mkdtempSync(join(tmpdir(), 'ats-team-')), 'acme-team');
  cpSync(EXAMPLE_TEAM, root, { recursive: true });
  return root;
}

/** A temp team folder holding `toml` as team.toml; returns its root. */
export function teamWith(toml: string): string {
  const root = mkdtempSync(join(tmpdir(), 'ats-team-'));
  writeFileSync(join(root, 'team.toml'), toml);
  return root;
}

export const MINIMAL = '[team]\nname = "Test"\nprefix = "T"\n';
