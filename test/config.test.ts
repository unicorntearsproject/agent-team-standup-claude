import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { teamRoles } from '../src/catalog.ts';
import { findTeamRoot, loadTeam } from '../src/config/load.ts';
import { ConfigError, errorReport, UsageError } from '../src/errors.ts';
import { exampleTeam, MINIMAL, teamWith } from './helpers.ts';

test('a minimal team gets the defaults and only the Strategist', () => {
  const config = loadTeam(teamWith(MINIMAL));
  assert.equal(config.team.owner, 'the owner');
  assert.equal(config.hub.enabled, false);
  assert.equal(config.launch.frontend, 'cli');
  const roles = teamRoles(config);
  assert.deepEqual(
    roles.map((role) => role.id),
    ['strategist'],
  );
  assert.equal(roles[0]?.session, 'T Strategist');
  assert.equal(roles[0]?.model, 'opus');
});

test('the example team loads, with tier models and a per-role override', () => {
  const config = loadTeam(exampleTeam());
  const roles = teamRoles(config);
  assert.equal(roles[0]?.id, 'strategist');
  const code = roles.find((role) => role.id === 'code');
  assert.equal(code?.effort, 'medium');
  assert.equal(code?.model, 'fable');
  assert.equal(config.projects[0]?.relative, '../acme-web');
  assert.ok(config.projects[0]?.path.endsWith('acme-web'));
});

test('every problem in team.toml is reported at once', () => {
  const root = teamWith(`
[team]
name = "Test"
prefx = "T"
[launch]
frontend = "emacs"
[board]
stages = ["a"]
done_stage = "b"
`);
  try {
    loadTeam(root);
    assert.fail('expected a ConfigError');
  } catch (error) {
    assert.ok(error instanceof ConfigError);
    const text = error.problems.join('\n');
    assert.match(text, /team\.prefix must be/);
    assert.match(text, /team\.prefx is not a known setting/);
    assert.match(text, /launch\.frontend must be one of/);
    assert.match(text, /board\.done_stage "b" must be one of board\.stages/);
  }
});

test('unknown roles, a hub role without a hub, and bad people profiles are errors', () => {
  const config = loadTeam(
    teamWith(
      `${MINIMAL}[roles]\nenabled = ["strategist", "hub", "wizard"]\n[people.sam]\nroles = ["qa"]\n`,
    ),
  );
  assert.throws(
    () => teamRoles(config),
    (error: unknown) => {
      assert.ok(error instanceof ConfigError);
      const text = error.problems.join('\n');
      assert.match(text, /no role "wizard"/);
      assert.match(text, /"hub" needs \[hub\] enabled = true/);
      assert.match(text, /people\.sam: "qa" is not an enabled role/);
      return true;
    },
  );
});

test('broken TOML is a ConfigError naming the file', () => {
  assert.throws(() => loadTeam(teamWith('[team\n')), ConfigError);
});

test('findTeamRoot walks up from inside a role folder', () => {
  const root = teamWith(MINIMAL);
  const inner = join(root, 'roles', 'code');
  mkdirSync(inner, { recursive: true });
  assert.equal(findTeamRoot(inner), root);
});

// Regression: a config error printed a stack trace that buried the list of problems.
test('the CLI reports config and usage errors without a stack trace', () => {
  const config = errorReport(new ConfigError('team.toml', ['a', 'b']));
  assert.deepEqual(config.lines, ['team.toml:\n  - a\n  - b']);
  assert.equal(config.debug, undefined);
  assert.equal(config.code, 1);
  assert.equal(errorReport(new UsageError('bad')).code, 64);
  const bug = errorReport(new Error('boom'));
  assert.deepEqual(bug.lines, ['boom']);
  assert.match(bug.debug ?? '', /Error: boom\n\s+at /);
});
