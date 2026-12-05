import assert from 'node:assert/strict';
import { test } from 'node:test';
import { teamRoles } from '../src/catalog.ts';
import {
  type ClaudeRunner,
  rolesToSeed,
  SEED_MAX_TURNS,
  seedArgs,
  seedSessions,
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
  assert.equal(value('--model'), qa.model);
  assert.equal(value('--max-turns'), String(SEED_MAX_TURNS));
  assert.equal(seedArgs(qa, 'id-1', 'haiku')[args.indexOf('--model') + 1], 'haiku');
});

test('seeding runs in roles/, records claims only for runs that succeed, and skips seeded roles', () => {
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
  assert.ok(calls.every((c) => c.cwd.endsWith('/roles')));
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

test('a dry run runs nothing and records nothing', () => {
  const root = exampleTeam();
  const config = loadTeam(root);
  const failed = seedSessions(config, { dryRun: true }, () => assert.fail('must not run'), ids());
  assert.equal(failed, 0);
  assert.deepEqual(readRegistry(root), {});
});
