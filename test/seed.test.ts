import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { teamRoles } from '../src/catalog.ts';
import {
  type ClaudeRunner,
  fixArgs,
  fixModels,
  rolesToSeed,
  SEED_MAX_TURNS,
  seedArgs,
  run as seedCommand,
  seedSessions,
  stoppedAtTurnLimit,
} from '../src/commands/seed.ts';
import { loadTeam } from '../src/config/load.ts';
import { readRegistry, recordClaim } from '../src/hooks/registry.ts';
import { exampleTeam } from './helpers.ts';

function ids(): () => string {
  let n = 0;
  return () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
}

test('a seed run names the session, picks its id, loads the role and caps the turns', () => {
  const config = loadTeam(exampleTeam());
  const qa = teamRoles(config).find((r) => r.id === 'qa');
  assert.ok(qa);
  const args = seedArgs(qa, 'id-1');
  const value = (flag: string) => args[args.indexOf(flag) + 1];
  assert.deepEqual(args.slice(0, 2), ['-p', '/role qa']);
  assert.equal(value('--session-id'), 'id-1');
  assert.equal(value('--name'), 'ACME QA Team');
  assert.equal(value('--max-turns'), String(SEED_MAX_TURNS));
});

// Regression: seeding with one model for everyone overwrote the models chosen per role.
test('every role is seeded on its own model and effort, including per-role overrides', () => {
  const roles = teamRoles(loadTeam(exampleTeam()));
  const code = roles.find((r) => r.id === 'code');
  assert.equal(code?.effort, 'medium', 'the example team sets code to medium effort');
  assert.ok(new Set(roles.map((r) => r.model)).size > 1, 'the example team uses several models');
  for (const role of roles) {
    const args = seedArgs(role, 'id');
    assert.equal(args[args.indexOf('--model') + 1], role.model, role.id);
    assert.equal(args[args.indexOf('--effort') + 1], role.effort, role.id);
    assert.equal(args.filter((a) => a === '--model').length, 1);
  }
});

test('seeding runs at the team root, records claims only for runs that succeed, and skips seeded roles', () => {
  const root = exampleTeam();
  const config = loadTeam(root);
  recordClaim(root, 'existing', 'code');
  const calls: { args: string[]; cwd: string }[] = [];
  const runner: ClaudeRunner = (args, cwd) => {
    calls.push({ args, cwd });
    const failing = args[1] === '/role debugger';
    return {
      code: failing ? 1 : 0,
      stdout: JSON.stringify({ total_cost_usd: 0.01 }),
      stderr: failing ? 'boom' : '',
    };
  };
  const failed = seedSessions(config, {}, runner, ids());
  const roles = teamRoles(config).map((r) => r.id);
  assert.equal(calls.length, roles.length - 1, 'code already had a session');
  assert.ok(calls.every((c) => c.cwd === root));
  assert.ok(
    Object.entries(readRegistry(root)).every(([id, c]) => id === 'existing' || c.folder === '.'),
  );
  assert.equal(failed, 1);
  const claimed = Object.values(readRegistry(root))
    .map((c) => c.role)
    .sort();
  assert.deepEqual(claimed, roles.filter((r) => r !== 'debugger').sort());
  assert.deepEqual(
    rolesToSeed(config, false).map((r) => r.id),
    ['debugger'],
    'a rerun retries only the failure',
  );
  assert.equal(rolesToSeed(config, true).length, roles.length);
});

test('a run that stops at the turn limit still counts as seeded', () => {
  const root = exampleTeam();
  const config = loadTeam(root);
  const limit = JSON.stringify({ type: 'result', subtype: 'error_max_turns', total_cost_usd: 0.5 });
  const failed = seedSessions(config, {}, () => ({ code: 1, stdout: limit, stderr: '' }), ids());
  assert.equal(failed, 0);
  assert.equal(Object.keys(readRegistry(root)).length, teamRoles(config).length);
  assert.ok(!stoppedAtTurnLimit(JSON.stringify({ subtype: 'error_during_execution' })));
  assert.ok(!stoppedAtTurnLimit('not json'));
});

test('a dry run runs nothing and records nothing', () => {
  const root = exampleTeam();
  const config = loadTeam(root);
  const failed = seedSessions(config, { dryRun: true }, () => assert.fail('must not run'), ids());
  assert.equal(failed, 0);
  assert.deepEqual(readRegistry(root), {});
});

const ID_QA = '11111111-1111-4111-8111-111111111111';
const ID_CODE = '22222222-2222-4222-8222-222222222222';

test('fix-models resumes each claimed session once on its role model and effort', () => {
  const root = exampleTeam();
  const config = loadTeam(root);
  recordClaim(root, ID_QA, 'qa'); // recorded before claims had a folder: roles/
  recordClaim(root, ID_CODE, 'code', '.');
  recordClaim(root, 'not-a-session-id', 'auditor');
  recordClaim(root, '33333333-3333-4333-8333-333333333333', 'marketing'); // no longer on the team
  const calls: string[][] = [];
  const folders = new Map<string, string>();
  const failed = fixModels(config, [], false, (args, cwd) => {
    calls.push(args);
    folders.set(args[args.indexOf('--resume') + 1] ?? '', cwd);
    return { code: 0, stdout: '{}', stderr: '' };
  });
  assert.equal(failed, 0);
  assert.equal(folders.get(ID_QA), join(root, 'roles'), 'each session resumes where it lives');
  assert.equal(folders.get(ID_CODE), root);
  const roles = new Map(teamRoles(config).map((r) => [r.id, r]));
  const resumed = calls.map((a) => a[a.indexOf('--resume') + 1]).sort();
  assert.deepEqual(resumed, [ID_QA, ID_CODE].sort());
  for (const args of calls) {
    const role = args.includes(ID_QA) ? roles.get('qa') : roles.get('code');
    assert.equal(args[args.indexOf('--model') + 1], role?.model);
    assert.equal(args[args.indexOf('--effort') + 1], role?.effort);
  }
  assert.deepEqual(fixArgs(roles.get('qa') ?? assert.fail(), ID_QA).slice(-4, -2), [
    '--max-turns',
    '1',
  ]);
});

test('fix-models can be limited to some roles and rejects roles not on the team', () => {
  const root = exampleTeam();
  const config = loadTeam(root);
  recordClaim(root, ID_QA, 'qa');
  recordClaim(root, ID_CODE, 'code');
  const calls: string[][] = [];
  fixModels(config, ['code'], false, (args) => {
    calls.push(args);
    return { code: 0, stdout: '{}', stderr: '' };
  });
  assert.equal(calls.length, 1);
  assert.ok(calls[0]?.includes(ID_CODE));
  assert.throws(() => fixModels(config, ['wizard'], true), /not on this team: wizard/);
});

test('there is no model override: --model is rejected before anything runs', async () => {
  await assert.rejects(seedCommand(['--model', 'sonnet']), /Unknown option '--model'/);
});
