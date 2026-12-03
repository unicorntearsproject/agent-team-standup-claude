import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ConfigError } from '../../src/errors.ts';
import { compilePolicy, settingsPermissions } from '../../src/guard/compile.ts';
import { checkCompiledPolicy } from '../../src/guard/compiled.ts';
import { loadFrameworkPolicy, parseFrameworkPolicy } from '../../src/guard/framework.ts';
import type { TeamGuardConfig } from '../../src/guard/types.ts';

const ALL_PACKS = Object.keys(loadFrameworkPolicy().packs);

function problemsOf(fn: () => unknown): string[] {
  try {
    fn();
  } catch (error) {
    assert.ok(error instanceof ConfigError, `expected ConfigError, got ${String(error)}`);
    return error.problems;
  }
  assert.fail('expected a ConfigError');
}

test('the framework policy has every pack the docs promise', () => {
  for (const pack of ['core', 'git', 'sql', 'rails', 'terraform', 'aws', 'kubernetes']) {
    assert.ok(ALL_PACKS.includes(pack), pack);
  }
  assert.ok(ALL_PACKS.includes('stripe') && ALL_PACKS.includes('email'));
});

test('default packs are core, git, sql, terraform, aws and kubernetes', () => {
  assert.deepEqual(compilePolicy().packs, ['core', 'git', 'sql', 'terraform', 'aws', 'kubernetes']);
});

test('the compiled policy is plain JSON and passes its own load check', () => {
  const policy = compilePolicy({ packs: ALL_PACKS });
  const roundTrip = JSON.parse(JSON.stringify(policy));
  assert.deepEqual(roundTrip, policy);
  assert.deepEqual(checkCompiledPolicy(roundTrip, 'test'), policy);
});

test('block rules come before ask rules, team rules last within each kind', () => {
  const policy = compilePolicy({
    rules: [
      { id: 'team-ask', kind: 'ask', pattern: 'x', settings: ['Bash(x*)'], reason: 'x' },
      { id: 'team-block', kind: 'block', pattern: 'y', reason: 'y' },
    ],
  });
  const kinds = policy.rules.map((rule) => rule.kind);
  assert.equal(kinds.lastIndexOf('block') < kinds.indexOf('ask'), true);
  const blocks = policy.rules.filter((rule) => rule.kind === 'block');
  assert.equal(blocks.at(-1)?.id, 'team-block');
  assert.equal(policy.rules.at(-1)?.id, 'team-ask');
});

test('every prompted ask rule has a settings pattern, so auto mode still prompts', () => {
  for (const rule of compilePolicy({ packs: ALL_PACKS }).rules) {
    if (rule.kind === 'ask' && rule.prompt !== null) {
      assert.ok(rule.settings.length > 0, `${rule.id} has no settings pattern`);
    }
  }
});

test('turning off the aws pack removes its settings entries', () => {
  const on = settingsPermissions(compilePolicy());
  const off = settingsPermissions(
    compilePolicy({ packs: ['core', 'git', 'sql', 'terraform', 'kubernetes'] }),
  );
  assert.ok(on.ask.includes('Bash(aws * delete-*)'));
  assert.ok(on.ask.includes('Bash(aws s3 rm *)'));
  assert.equal(
    off.ask.some((entry) => entry.startsWith('Bash(aws ')),
    false,
  );
  assert.deepEqual(
    off.ask,
    on.ask.filter((entry) => !entry.startsWith('Bash(aws ')),
  );
});

test('settings lists are de-duplicated, stable, and include the read denials', () => {
  const team: TeamGuardConfig = {
    rules: [
      {
        id: 'again',
        kind: 'ask',
        pattern: 'rebase',
        settings: ['Bash(git rebase *)', 'Bash(./deploy.sh*)'],
        reason: 'x',
      },
    ],
  };
  const first = settingsPermissions(compilePolicy(team));
  assert.deepEqual(first, settingsPermissions(compilePolicy(team)));
  assert.equal(first.ask.filter((entry) => entry === 'Bash(git rebase *)').length, 1);
  assert.equal(first.ask.at(-1), 'Bash(./deploy.sh*)');
  assert.deepEqual(first.deny, [
    'Read(**/.env)',
    'Read(**/*.pem)',
    'Read(**/id_rsa*)',
    'Read(**/credentials)',
  ]);
});

test('a team cannot turn off core, and unknown packs are errors', () => {
  const problems = problemsOf(() => compilePolicy({ packs: ['git', 'nope'] }));
  assert.equal(problems.length, 2);
  assert.match(problems.join('\n'), /unknown pack "nope"/);
  assert.match(problems.join('\n'), /core pack can't be turned off/);
});

test('team rule errors are all listed at once', () => {
  const problems = problemsOf(() =>
    compilePolicy({
      where: [],
      rules: [
        { id: 'bad-regex', kind: 'block', pattern: '(', reason: 'x' },
        { id: 'no-settings', kind: 'ask', pattern: 'x', reason: 'x' },
        { id: 'git-rebase', kind: 'block', pattern: 'x', reason: 'x' },
      ],
    }),
  );
  const all = problems.join('\n');
  assert.match(all, /rules\[0\]\.pattern is not a valid regular expression/);
  assert.match(all, /rules\[1\].*needs at least one settings pattern/);
  assert.match(all, /rules\[2\]: the id "git-rebase" is already used/);
  assert.match(all, /where must name at least one place/);
});

test('an unprompted team ask rule needs no settings pattern', () => {
  const policy = compilePolicy({
    rules: [{ id: 'seed', kind: 'ask', pattern: 'seed', reason: 'x', prompted: false }],
  });
  assert.equal(policy.rules.at(-1)?.prompt, null);
});

test('a team where list replaces the default place words', () => {
  assert.deepEqual(compilePolicy({ where: ['the demo box'] }).where, ['the demo box']);
  assert.ok(compilePolicy().where.includes('the cloud account'));
});

test('the framework loader reports every problem in a bad policy', () => {
  const problems = problemsOf(() =>
    parseFrameworkPolicy({
      format: 2,
      default_packs: ['core', 'ghost'],
      where: ['dev'],
      undo: '(',
      deny: ['not a permission'],
      packs: { core: { description: 'c' } },
      rules: [
        { id: 'a', pack: 'elsewhere', kind: 'block', pattern: 'x', reason: 'r' },
        { id: 'a', pack: 'core', kind: 'block', pattern: 'x', reason: 'r', prompt: 'y' },
      ],
    }),
  );
  const all = problems.join('\n');
  for (const expected of [
    /format must be 1/,
    /default_packs: unknown pack "ghost"/,
    /undo is not a valid regular expression/,
    /deny: "not a permission"/,
    /unknown pack "elsewhere"/,
    /duplicate id "a"/,
    /prompt and prompted are for ask rules only/,
  ]) {
    assert.match(all, expected);
  }
});

test('the compiled-policy check rejects a wrong format and bad rules', () => {
  const policy = compilePolicy();
  const problems = problemsOf(() =>
    checkCompiledPolicy({ ...policy, format: 0, rules: [{ id: 'x' }] }, 'policy.json'),
  );
  assert.match(problems.join('\n'), /format is 0, expected 1/);
  assert.match(problems.join('\n'), /rules\[0\]\.pattern must be a non-empty string/);
});
