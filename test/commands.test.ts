import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { withTeamDefaults } from '../src/commands/board.ts';
import { generatedChecks, teamChecks } from '../src/commands/doctor.ts';
import { claudeArgs } from '../src/commands/launch.ts';
import { loadTeam } from '../src/config/load.ts';
import { planFiles } from '../src/generate/plan.ts';
import { writePlan } from '../src/generate/prepare.ts';
import { exampleTeam } from './helpers.ts';

test('start passes the session name, model and effort to claude, then any extra options', () => {
  assert.deepEqual(claudeArgs('ACME QA Team', 'sonnet', 'medium', ['--continue']), [
    '--name',
    'ACME QA Team',
    '--model',
    'sonnet',
    '--effort',
    'medium',
    '--continue',
  ]);
});

test('doctor: never prepared, then up to date, then a hand edit and a removed role are reported', () => {
  const root = exampleTeam();
  const config = loadTeam(root);
  assert.match(generatedChecks(config)[0]?.text ?? '', /never generated/);
  writePlan(root, planFiles(config).files);
  assert.ok(generatedChecks(config).some((c) => c.status === 'OK' && /up to date/.test(c.text)));
  writeFileSync(join(root, 'roles', 'qa', 'CLAUDE.md'), 'edited\n');
  mkdirSync(join(root, 'roles', 'marketing'));
  const texts = generatedChecks(config).map((c) => `${c.status} ${c.text}`);
  assert.ok(texts.some((t) => /^WARN roles\/qa\/CLAUDE\.md was edited by hand/.test(t)));
  assert.ok(texts.some((t) => /^FAIL 1 generated file/.test(t)));
  assert.ok(texts.some((t) => /^WARN roles\/marketing is no longer on the team/.test(t)));
});

test('doctor: missing projects and an un-ignored roles folder are warnings', () => {
  const config = loadTeam(exampleTeam());
  const texts = teamChecks(config).map((c) => `${c.status} ${c.text}`);
  assert.ok(texts.some((t) => /^WARN project acme-web: .* not found/.test(t)));
  assert.ok(texts.some((t) => /^WARN the hub is on but not checked out/.test(t)));
  assert.ok(texts.some((t) => /^WARN \.gitignore should list roles\//.test(t)));
  assert.ok(texts.some((t) => /^WARN \.gitignore should list \/\.claude\//.test(t)));
});

test('prepare never overwrites a team root file it did not write, and doctor says so', () => {
  const root = exampleTeam();
  const config = loadTeam(root);
  mkdirSync(join(root, '.claude'));
  writeFileSync(join(root, '.claude', 'settings.json'), '{"mine": true}\n');
  const first = writePlan(root, planFiles(config).files);
  assert.deepEqual(first.skipped, ['.claude/settings.json']);
  assert.equal(readFileSync(join(root, '.claude', 'settings.json'), 'utf8'), '{"mine": true}\n');
  assert.ok(first.written.includes('.claude/CLAUDE.md'));
  const texts = generatedChecks(config).map((c) => `${c.status} ${c.text}`);
  assert.ok(
    texts.some((t) => /^OK .*up to date/.test(t)),
    'a kept file is not stale',
  );
  // A file ats wrote is still updated, and one edited after that is then kept.
  writeFileSync(join(root, '.claude', 'CLAUDE.md'), 'edited\n');
  assert.deepEqual(writePlan(root, planFiles(config).files).skipped, [
    '.claude/settings.json',
    '.claude/CLAUDE.md',
  ]);
  assert.ok(
    generatedChecks(config).some((c) =>
      /\.claude\/CLAUDE\.md was edited by hand; prepare leaves it alone/.test(c.text),
    ),
  );
  // roles/ belongs to ats: a hand edit there is overwritten.
  writeFileSync(join(root, 'roles', 'qa', 'CLAUDE.md'), 'edited\n');
  assert.ok(writePlan(root, planFiles(config).files).written.includes('roles/qa/CLAUDE.md'));
});

test('board commands get the team defaults unless given on the command line', () => {
  const root = exampleTeam();
  const args = withTeamDefaults(['render', '--out', '/custom'], root);
  assert.equal(args[args.indexOf('--board') + 1], join(root, 'hub', 'board'));
  assert.equal(args[args.indexOf('--out') + 1], '/custom');
  assert.equal(args.filter((a) => a === '--out').length, 1);
  assert.equal(args[args.indexOf('--stages') + 1], 'proposed,local,dev,production,parked');
  assert.deepEqual(withTeamDefaults(['check'], undefined), ['check']);
});
