import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { writeFileAtomic } from '../src/fsx.ts';

test('writeFileAtomic creates parents, replaces content and leaves no temp files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ats-fsx-'));
  const file = join(dir, 'a', 'b', 'state.json');
  writeFileAtomic(file, 'one');
  writeFileAtomic(file, 'two');
  assert.equal(readFileSync(file, 'utf8'), 'two');
  assert.deepEqual(readdirSync(join(dir, 'a', 'b')), ['state.json']);
});
