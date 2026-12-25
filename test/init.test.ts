import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { teamRoles } from '../src/catalog.ts';
import { teamChecks } from '../src/commands/doctor.ts';
import { loadTeam } from '../src/config/load.ts';
import { ConfigError, UsageError } from '../src/errors.ts';
import { planFiles } from '../src/generate/plan.ts';
import { writePlan } from '../src/generate/prepare.ts';
import { checkAnswers, defaultPrefix } from '../src/init/answers.ts';
import { checkAws, principalArn } from '../src/init/aws-check.ts';
import { frameworkSpec } from '../src/init/command.ts';
import {
  askAnswers,
  type Prompter,
  siblingRepos,
  suggestedProjects,
} from '../src/init/questions.ts';
import { FRAMEWORK_SPEC, nestedProjects, scaffold, yarnrc } from '../src/init/scaffold.ts';

function scripted(answers: Record<string, string>): Prompter & { asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    async ask(question, fallback) {
      asked.push(question);
      const key = Object.keys(answers).find((k) => question.includes(k));
      return key !== undefined ? (answers[key] ?? '') : (fallback ?? '');
    },
    close() {},
  };
}

test('defaultPrefix uses initials or the single word', () => {
  assert.equal(defaultPrefix('Acme Widgets'), 'AW');
  assert.equal(defaultPrefix('acme'), 'ACME');
});

test('answers are checked, with every problem listed', () => {
  assert.throws(
    () =>
      checkAnswers({
        roles: ['wizard', 'hub'],
        board: { enabled: true, hosting: 'aws' },
        frontend: 'emacs',
      }),
    (error: unknown) => {
      assert.ok(error instanceof ConfigError);
      const text = error.problems.join('\n');
      for (const want of [
        /name is required/,
        /no role "wizard"/,
        /"hub" needs hub/,
        /needs board\.aws/,
        /frontend/,
      ]) {
        assert.match(text, want);
      }
      return true;
    },
  );
  const ok = checkAnswers({ name: 'Acme', roles: ['qa'], packs: ['git'] });
  assert.deepEqual(ok.roles, ['strategist', 'qa']);
  assert.deepEqual(ok.packs, ['core', 'git']);
});

test('a scaffolded team loads and prepares, and nothing is overwritten', () => {
  const root = mkdtempSync(join(tmpdir(), 'ats-init-'));
  const answers = checkAnswers({
    name: 'Acme Widgets',
    owner: 'Sam',
    projects: [{ path: '../web' }],
    roles: ['strategist', 'code', 'hub'],
    hub: { enabled: true, repo: 'git@example.com:acme/hub.git' },
    board: { enabled: true, hosting: 'aws', aws: { profile: 'acme', region: 'us-east-1' } },
    packs: ['core', 'git', 'stripe'],
    people: { sam: ['strategist'] },
  });
  writeFileSync(join(root, 'README.md'), 'mine\n');
  const written = scaffold(root, answers, 'link:../framework');
  assert.ok(!written.includes('README.md'));
  assert.equal(readFileSync(join(root, 'README.md'), 'utf8'), 'mine\n');
  assert.match(readFileSync(join(root, '.yarnrc.yml'), 'utf8'), /nodeLinker: node-modules/);
  assert.match(readFileSync(join(root, '.gitignore'), 'utf8'), /^roles\/$/m);
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.dependencies['agent-team-standup'], 'link:../framework');
  // Regression: AWS answers used to give a team.toml that failed to load (no bucket yet).
  const config = loadTeam(root);
  writePlan(root, planFiles(config).files);
  assert.equal(
    config.board.hosting,
    'wiki',
    'starts on the wiki board until the module is deployed',
  );
  assert.deepEqual(config.board.aws && [config.board.aws.profile, config.board.aws.bucket], [
    'acme',
    '',
  ]);
  assert.ok(
    teamChecks(config).some(
      (c) => c.status === 'WARN' && /AWS board is set up but not on/.test(c.text),
    ),
  );
  // Switched on without a bucket, it is still an error.
  const toml = readFileSync(join(root, 'team.toml'), 'utf8').replace(
    'hosting = "wiki"',
    'hosting = "aws"',
  );
  writeFileSync(join(root, 'team.toml'), toml);
  assert.throws(() => loadTeam(root), /board\.aws\.bucket must be a non-empty string/);
  assert.equal(config.team.prefix, 'AW');
  assert.deepEqual(config.guard.packs, ['core', 'git', 'stripe']);
  assert.deepEqual(
    teamRoles(config).map((r) => r.id),
    ['strategist', 'code', 'hub'],
  );
  assert.equal(config.projects[0]?.name, 'web');
});

test('the questions ask one add-or-skip per role and skip the hub role without a hub', async () => {
  const parent = mkdtempSync(join(tmpdir(), 'ats-q-'));
  mkdirSync(join(parent, 'web', '.git'), { recursive: true });
  const team = join(parent, 'team');
  mkdirSync(team);
  assert.deepEqual(siblingRepos(team), ['web']);
  const prompter = scripted({
    'Team name': 'Acme',
    'shared wiki hub': 'n',
    'in-flight board': 'n',
    'Add Debugger': 'n',
  });
  const answers = await askAnswers(team, prompter);
  assert.ok(!prompter.asked.some((q) => q.includes('Add Hub Keeper')));
  assert.ok(!prompter.asked.some((q) => q.includes('Add Strategist')));
  assert.ok(answers.roles.includes('code'), 'suggested roles default to yes');
  assert.ok(!answers.roles.includes('debugger'));
  assert.ok(!answers.roles.includes('marketing'), 'optional roles default to no');
  assert.deepEqual(answers.projects, [{ name: 'web', path: '../web' }]);
});

test('projects inside the team folder are suggested first and kept out of its git', async () => {
  const team = mkdtempSync(join(tmpdir(), 'ats-nested-'));
  mkdirSync(join(team, 'game', '.git'), { recursive: true });
  mkdirSync(join(team, 'notes'));
  assert.deepEqual(suggestedProjects(team), ['game']);
  const answers = await askAnswers(
    team,
    scripted({ 'Team name': 'Acme', 'shared wiki hub': 'n', 'in-flight board': 'n' }),
  );
  assert.deepEqual(answers.projects, [{ name: 'game', path: 'game' }]);
  const mixed = checkAnswers({
    name: 'Acme',
    projects: [{ path: 'game' }, { path: './apps/site/' }, { path: '../web' }, { path: '/srv/x' }],
  });
  assert.deepEqual(nestedProjects(mixed), ['/game/', '/apps/site/']);
  scaffold(team, mixed, 'portal:../framework');
  const ignore = readFileSync(join(team, '.gitignore'), 'utf8');
  assert.match(ignore, /^\/game\/$/m);
  assert.match(ignore, /^\/apps\/site\/$/m);
  assert.doesNotMatch(ignore, /web|srv/);
  assert.equal(loadTeam(team).projects[0]?.path, join(team, 'game'));
});

test('the AWS check reads identity, simulates permissions and reports what is missing', () => {
  const calls: string[][] = [];
  const result = checkAws('p', 'us-east-1', (args) => {
    calls.push(args);
    if (args[0] === 'sts') {
      return {
        code: 0,
        stdout: JSON.stringify({
          Account: '111122223333',
          Arn: 'arn:aws:sts::111122223333:assumed-role/Dev/me',
        }),
        stderr: '',
      };
    }
    const names = args.slice(args.indexOf('--action-names') + 1, args.indexOf('--profile'));
    const results = names.map((n) => ({
      EvalActionName: n,
      EvalDecision: n === 's3:CreateBucket' ? 'implicitDeny' : 'allowed',
    }));
    return { code: 0, stdout: JSON.stringify({ EvaluationResults: results }), stderr: '' };
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.missing, ['s3:CreateBucket']);
  assert.ok(calls.every((c) => c.includes('--profile') && c.includes('p')));
  assert.equal(
    principalArn('arn:aws:sts::111122223333:assumed-role/Dev/me'),
    'arn:aws:iam::111122223333:role/Dev',
  );
  const noCli = checkAws('p', 'r', () => ({ code: 127, stdout: '', stderr: '' }));
  assert.equal(noCli.ok, false);
  assert.match(noCli.notes[0] ?? '', /not installed/);
});

test('init refuses a link: framework, which would install no ats command', () => {
  assert.equal(frameworkSpec(undefined), FRAMEWORK_SPEC);
  assert.equal(frameworkSpec('portal:../fw'), 'portal:../fw');
  assert.throws(
    () => frameworkSpec('link:../fw'),
    (e: unknown) => e instanceof UsageError && /portal:\.\.\/fw/.test(e.message),
  );
});

test('a GitHub framework is approved for Yarn by its URL; other specs need no approval', () => {
  assert.match(
    yarnrc(FRAMEWORK_SPEC),
    /^approvedGitRepositories:\n {2}- "https:\/\/github\.com\/unicorntearsproject\/agent-team-standup-claude\.git"$/m,
  );
  assert.match(yarnrc('github:acme/fw'), /"https:\/\/github\.com\/acme\/fw\.git"/);
  assert.doesNotMatch(yarnrc('portal:../fw'), /approvedGitRepositories/);
});
