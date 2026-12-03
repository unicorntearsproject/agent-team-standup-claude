import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTeam } from '../src/config/load.ts';
import { planFiles } from '../src/generate/plan.ts';
import { writePlan } from '../src/generate/prepare.ts';
import { madeCommit, roleSessionStart, tabPrompt, tabSessionStart } from '../src/hooks/events.ts';
import { lookupClaim } from '../src/hooks/registry.ts';
import { exampleTeam } from './helpers.ts';

function preparedTeam() {
  const root = exampleTeam();
  const config = loadTeam(root);
  writePlan(root, planFiles(config).files);
  return config;
}

test('a role folder session is always named for its role', () => {
  const config = preparedTeam();
  const result = roleSessionStart(config, 'qa', 'Hub: in sync at abc123');
  assert.deepEqual(result.hookSpecificOutput, {
    hookEventName: 'SessionStart',
    sessionTitle: 'ACME QA Team',
    additionalContext: 'Hub: in sync at abc123',
  });
});

test('/role claims a role for a tab, names it and hands it the expanded brief', () => {
  const config = preparedTeam();
  const result = tabPrompt(config, { session_id: 'tab-1', prompt: '/role code' });
  assert.equal(result?.hookSpecificOutput?.sessionTitle, 'ACME Code Team');
  const context = result?.hookSpecificOutput?.additionalContext ?? '';
  assert.match(context, /You are ACME Code Team/);
  assert.match(context, /# Rules: application code/, 'imported rules are inlined');
  assert.doesNotMatch(context, /^@\.rules\//m);
  assert.equal(lookupClaim(config.root, 'tab-1')?.role, 'code');
});

test('the expanded /role command text also counts as a claim', () => {
  const config = preparedTeam();
  const result = tabPrompt(config, {
    session_id: 't2',
    prompt: '<!-- ats-role: qa -->\nYou are now…',
  });
  assert.equal(result?.hookSpecificOutput?.sessionTitle, 'ACME QA Team');
});

test('ordinary prompts are left alone; unknown roles get the list', () => {
  const config = preparedTeam();
  assert.equal(
    tabPrompt(config, { session_id: 't', prompt: 'please fix the role picker' }),
    undefined,
  );
  const unknown = tabPrompt(config, { session_id: 't', prompt: '/role wizard' });
  assert.match(
    unknown?.hookSpecificOutput?.additionalContext ?? '',
    /no "wizard" role.*strategist/,
  );
  assert.equal(unknown?.hookSpecificOutput?.sessionTitle, undefined);
});

test('a restored tab gets its name back; after a clear it also gets its brief', () => {
  const config = preparedTeam();
  tabPrompt(config, { session_id: 'tab-9', prompt: '/role qa' });
  const resumed = tabSessionStart(config, { session_id: 'tab-9', source: 'resume' });
  assert.equal(resumed.hookSpecificOutput?.sessionTitle, 'ACME QA Team');
  assert.equal(resumed.hookSpecificOutput?.additionalContext, undefined);
  const cleared = tabSessionStart(config, { session_id: 'tab-9', source: 'clear' });
  assert.match(cleared.hookSpecificOutput?.additionalContext ?? '', /# QA Team/);
  const fresh = tabSessionStart(config, { session_id: 'new-tab', source: 'startup' });
  assert.equal(fresh.hookSpecificOutput?.sessionTitle, undefined);
  assert.match(fresh.hookSpecificOutput?.additionalContext ?? '', /type `\/role <name>`/);
});

test('madeCommit spots git commits, including with global options', () => {
  assert.ok(madeCommit('git commit -m "x"'));
  assert.ok(madeCommit('git -C /repo commit -m x'));
  assert.ok(madeCommit('cd a && git commit -qm x'));
  assert.ok(!madeCommit('git status'));
  assert.ok(!madeCommit('git log --grep commit'));
});
