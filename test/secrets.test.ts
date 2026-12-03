import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { decodeBase64, type Finding, scanPaths, scanText } from '../src/secrets/scan.ts';

// Fake secrets are assembled at run time so no secret-shaped string is ever committed.
const AWS_KEY = `AKIA${'Q'.repeat(16)}`;
const GH_TOKEN = `ghp_${'a1'.repeat(18)}`;

function kinds(text: string): string[] {
  const out: Finding[] = [];
  scanText(text, 'x', out);
  return out.map((finding) => finding.kind);
}

test('finds common secret types and reports the line, never the value', () => {
  const out: Finding[] = [];
  scanText(`one\nkey = ${AWS_KEY}\n`, 'f.txt', out);
  assert.deepEqual(out, [{ where: 'f.txt', line: 2, kind: 'AWS access key id' }]);
  assert.deepEqual(kinds(`token: ${GH_TOKEN}`), ['GitHub token']);
  assert.deepEqual(kinds(`-----BEGIN OPENSSH PRIVATE ${'KEY'}-----`), ['private key']);
});

test('placeholders are not findings', () => {
  assert.deepEqual(kinds('postgres://app:app@localhost/db'), []);
  assert.deepEqual(kinds('postgres://app:<password>@localhost/db'), []);
  assert.deepEqual(kinds('api_key = "<your-key-goes-here>"'), []);
  assert.deepEqual(kinds(['password: $', '{DB_PASSWORD_FROM_ENV}'].join('')), []);
});

test('looks inside base64 and gzipped base64 values', () => {
  const script = `#!/bin/sh\n# start-up script for the web servers\nexport AWS_KEY=${AWS_KEY}\n`;
  assert.deepEqual(kinds(Buffer.from(script).toString('base64')), ['AWS access key id']);
  const zipped = gzipSync(Buffer.from(script)).toString('base64');
  assert.equal(decodeBase64(zipped), script);
});

test('named secret values in JSON name/value pairs are findings', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ats-scan-'));
  writeFileSync(
    join(dir, 'task.json'),
    JSON.stringify({
      environment: [
        { name: 'API_TOKEN', value: 'q8w7e6r5t4y3' },
        { name: 'MODE', value: 'production' },
      ],
    }),
  );
  const result = scanPaths([dir]);
  assert.equal(result.findings.length, 1);
  assert.equal(result.findings[0]?.kind, 'named secret value');
  assert.match(result.findings[0]?.where ?? '', /environment\[0\] \(API_TOKEN\)/);
});

test('walks folders, skips .git and node_modules and binary files, flags missing paths', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ats-scan-'));
  mkdirSync(join(dir, '.git'));
  mkdirSync(join(dir, 'node_modules'));
  writeFileSync(join(dir, '.git', 'config'), AWS_KEY);
  writeFileSync(join(dir, 'node_modules', 'x.js'), AWS_KEY);
  writeFileSync(
    join(dir, 'blob.bin'),
    Buffer.concat([Buffer.from([0, 1, 2]), Buffer.from(AWS_KEY)]),
  );
  writeFileSync(join(dir, 'notes.md'), 'nothing here\n');
  const result = scanPaths([dir, join(dir, 'missing')]);
  assert.equal(result.findings.length, 0);
  assert.equal(result.files, 2);
  assert.deepEqual(result.unreadable, [join(dir, 'missing')]);
});

test('code that reads a secret is not a finding; a quoted or .env value still is', () => {
  const word = ['pass', 'word'].join('');
  assert.deepEqual(kinds(`const ${word} = match.groups?.p ?? '';`), []);
  assert.deepEqual(kinds(`apiKey: config.secrets.apiKey;`), []);
  assert.deepEqual(kinds(`${word} = "Sup3r.secret${'9'.repeat(6)}"`), [
    'generic secret assignment',
  ]);
  assert.deepEqual(kinds(`API_KEY=abcdef${'7'.repeat(8)}.xyz`), ['generic secret assignment']);
});
