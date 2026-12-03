/** Shared fixtures for the board tests: a small valid board written to a temporary folder. */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RunResult } from '../../src/board/runner.ts';

export const NOW = new Date('2026-12-02T12:00:00Z');

export const ITEM = {
  title: 'New sign-up flow',
  detail: 'Waiting for the copy review',
  stage: 'staging',
  who: 'Sam',
  waiting_on: 'Riley (copy review)',
  bugs: ['signup-email-typo'],
  updated: '2026-12-01T18:31:00Z',
  updated_by: 'Builder',
};

export const SHIPPED = {
  title: 'Billing page',
  stage: 'production',
  shipped: '2026-11-30',
  commit: 'abc1234',
  updated: '2026-11-30T10:00:00Z',
  updated_by: 'Builder',
};

export const PERSON = { name: 'Alex', updated: '2026-12-02T09:00:00Z', now: ['Reviewing'] };

/** Writes a board folder; `files` maps relative paths to JSON values or raw strings. */
export function makeBoard(files: Record<string, unknown>): string {
  const dir = mkdtempSync(join(tmpdir(), 'ats-board-'));
  mkdirSync(join(dir, 'items'));
  mkdirSync(join(dir, 'people'));
  for (const [path, value] of Object.entries(files)) {
    writeFileSync(join(dir, path), typeof value === 'string' ? value : JSON.stringify(value));
  }
  return dir;
}

/** A valid board: one waiting item, one shipped item, one person and a site.json. */
export function validBoard(extra: Record<string, unknown> = {}): string {
  return makeBoard({
    'site.json': { title: 'Acme in flight', notes: 'A note' },
    'items/sign-up-flow.json': ITEM,
    'items/billing-page.json': SHIPPED,
    'people/alex.json': PERSON,
    ...extra,
  });
}

/** A fake `aws` runner: records calls and answers from `respond`. */
export function fakeRunner(respond: (args: readonly string[]) => Partial<RunResult> = () => ({})) {
  const calls: { command: string; args: readonly string[] }[] = [];
  const runner = async (command: string, args: readonly string[]): Promise<RunResult> => {
    calls.push({ command, args });
    return { code: 0, stdout: '', stderr: '', ...respond(args) };
  };
  return { runner, calls };
}
