import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { test } from 'node:test';
import { catalog } from '../src/catalog.ts';
import { loadTeam } from '../src/config/load.ts';
import { planFiles } from '../src/generate/plan.ts';
import { writePlan } from '../src/generate/prepare.ts';
import { guardHook } from '../src/guard/command.ts';
import { exampleTeam, MINIMAL, teamWith } from './helpers.ts';

/** A team with every catalog role, the hub and the AWS board on: the widest render. */
function everythingTeam(): string {
  const all = [...catalog().keys()].map((id) => `"${id}"`).join(', ');
  return teamWith(`
[team]
name = "Wide"
prefix = "W"
[[projects]]
name = "app"
path = "../app"
[roles]
enabled = [${all}]
[hub]
enabled = true
[board]
enabled = true
hosting = "aws"
[board.aws]
profile = "p"
region = "us-east-1"
bucket = "b"
[people.sam]
roles = ["qa"]
[conventions]
commit_prefix = "[sam]"
`);
}

const LINK = /\]\(([^)#\s]+)(#[^)]*)?\)/g;

test('every role renders with no leftover template tags and no dead links', () => {
  for (const root of [everythingTeam(), teamWith('[team]\nname = "Min"\nprefix = "M"\n')]) {
    const { files } = planFiles(loadTeam(root));
    const paths = new Set(files.map((file) => file.path));
    for (const file of files.filter((f) => f.path.endsWith('.md'))) {
      assert.doesNotMatch(file.content, /\{\{|\}\}/, `${file.path} has a template tag left`);
      for (const match of file.content.matchAll(LINK)) {
        const target = match[1] ?? '';
        if (/^[a-z]+:/.test(target)) continue;
        const resolved = posix.normalize(posix.join(posix.dirname(file.path), target));
        assert.ok(paths.has(resolved), `${file.path} links to missing ${target}`);
      }
    }
  }
});

test('the settings ask list comes from the compiled guard policy', () => {
  const root = exampleTeam();
  const { files } = planFiles(loadTeam(root));
  const settings = JSON.parse(
    files.find((f) => f.path === 'roles/code/.claude/settings.json')?.content ?? '{}',
  );
  const policy = JSON.parse(files.find((f) => f.path === '.ats/guard.json')?.content ?? '{}');
  assert.ok(
    settings.permissions.ask.includes('Bash(./deploy.sh*)'),
    'team rule settings are in the ask list',
  );
  assert.ok(
    !settings.permissions.ask.some((p: string) => p.startsWith('Bash(kubectl')),
    'kubernetes pack is off',
  );
  assert.deepEqual(policy.packs, ['core', 'git', 'sql', 'terraform', 'aws']);
  assert.equal(settings.model, 'opus');
  assert.equal(settings.effortLevel, 'medium');
  assert.match(settings.hooks.PreToolUse[0].hooks[0].command, /guard --policy ".*guard\.json"$/);
});

test('the generated guard hook command runs: it blocks rm -rf and lets ls through', async () => {
  const root = exampleTeam();
  const config = loadTeam(root);
  writePlan(root, planFiles(config).files);
  const settings = JSON.parse(
    readFileSync(join(root, 'roles', 'qa', '.claude', 'settings.json'), 'utf8'),
  );
  const commandLine: string = settings.hooks.PreToolUse[0].hooks[0].command;
  const args = [...commandLine.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2] ?? '');
  const guardArgs = args.slice(args.indexOf('guard') + 1);
  const call = (cmd: string) =>
    JSON.stringify({
      tool_name: 'Bash',
      tool_input: { command: cmd },
      cwd: join(root, 'roles', 'qa'),
    });
  const blocked = await guardHook(guardArgs, call('rm -rf build'));
  assert.equal(blocked.code, 2);
  assert.doesNotMatch(blocked.stderr, /policy is broken/);
  assert.equal((await guardHook(guardArgs, call('ls -la'))).code, 0);
});

test('the tab layout settings carry the /role hooks and no model', () => {
  const { files } = planFiles(loadTeam(exampleTeam()));
  const root = JSON.parse(
    files.find((f) => f.path === 'roles/.claude/settings.json')?.content ?? '{}',
  );
  assert.equal(root.model, undefined);
  assert.match(root.hooks.UserPromptSubmit[0].hooks[0].command, / hook prompt /);
  assert.match(root.hooks.SessionStart[0].hooks[0].command, / hook session-start --tabs /);
});

test('only the Strategist keeps the question tool', () => {
  const { files } = planFiles(loadTeam(exampleTeam()));
  const deny = (path: string): string[] =>
    JSON.parse(files.find((f) => f.path === path)?.content ?? '{}').permissions.deny;
  assert.ok(!deny('roles/strategist/.claude/settings.json').includes('AskUserQuestion'));
  for (const role of ['code', 'qa', 'infra'])
    assert.ok(deny(`roles/${role}/.claude/settings.json`).includes('AskUserQuestion'), role);
  const tabs = JSON.parse(
    files.find((f) => f.path === 'roles/.claude/settings.json')?.content ?? '{}',
  );
  assert.ok(!tabs.permissions.deny.includes('AskUserQuestion'), 'tabs decide per role');
  const gate = tabs.hooks.PreToolUse.find(
    (h: { matcher: string }) => h.matcher === 'AskUserQuestion',
  );
  assert.match(gate.hooks[0].command, / hook ask --team "/);
});

test('the team root works as the tab folder too', () => {
  const { files } = planFiles(loadTeam(exampleTeam()));
  const file = (path: string) => files.find((f) => f.path === path)?.content;
  assert.equal(file('.claude/settings.json'), file('roles/.claude/settings.json'));
  assert.match(file('.claude/CLAUDE.md') ?? '', /^@\.\.\/roles\/CLAUDE\.md$/m);
  assert.match(file('.claude/commands/role.md') ?? '', /`roles\/\$ARGUMENTS\/CLAUDE\.md`/);
  assert.match(file('roles/.claude/commands/role.md') ?? '', /`\.\/\$ARGUMENTS\/CLAUDE\.md`/);
  assert.ok(files.some((f) => f.path === '.claude/agents/coder.md'));
});

test('a role is told about the projects and imports exactly its rules', () => {
  const { files } = planFiles(loadTeam(exampleTeam()));
  const qa = files.find((f) => f.path === 'roles/qa/CLAUDE.md')?.content ?? '';
  assert.match(qa, /\*\*acme-web:\*\*/);
  assert.match(qa, /## Acme additions/);
  assert.match(qa, /@\.rules\/safety\.md\n@\.rules\/tests\.md\n/);
  assert.ok(files.some((f) => f.path === 'roles/qa/.rules/tests.md'));
  assert.doesNotMatch(qa, /@\.rules\/infra\.md/);
});

test('a skipped role falls back in references', () => {
  const root = teamWith('[team]\nname = "T"\nprefix = "T"\n[roles]\nenabled = ["code", "qa"]\n');
  const { files } = planFiles(loadTeam(root));
  const qa = files.find((f) => f.path === 'roles/qa/CLAUDE.md')?.content ?? '';
  assert.doesNotMatch(qa, /Debugger/);
  assert.match(qa, /Report them to `T Code Team`/);
});

test('writePlan rewrites only what changed and records hashes', () => {
  const root = exampleTeam();
  const config = loadTeam(root);
  const first = writePlan(root, planFiles(config).files);
  assert.equal(first.unchanged.length, 0);
  const second = writePlan(root, planFiles(config).files);
  assert.equal(second.written.length, 0);
  const manifest = JSON.parse(readFileSync(join(root, '.ats', 'manifest.json'), 'utf8'));
  assert.ok(manifest.files['roles/qa/CLAUDE.md']);
  assert.ok(dirname(root));
});

test('the Infra role runs on sonnet/medium and its rules carry the team account and ownership', () => {
  const { files } = planFiles(loadTeam(exampleTeam()));
  const file = (path: string) => files.find((f) => f.path === path)?.content ?? '';
  const settings = JSON.parse(file('roles/infra/.claude/settings.json'));
  assert.equal(settings.model, 'sonnet');
  assert.equal(settings.effortLevel, 'medium');
  const rules = file('roles/infra/.rules/infra.md');
  assert.match(rules, /`--profile acme` `--region us-east-1`/);
  assert.match(rules, /name starts with `acme-` and it carries the tag `Project = acme`/);
  assert.match(rules, /terragrunt init -reconfigure/);
  assert.match(rules, /Never delete the shared Terragrunt cache/);
  assert.match(rules, /`ACME Infra Team` owns infrastructure/);
  assert.match(file('roles/infra/CLAUDE.md'), /You are the only role that runs `plan` and `apply`/);
});

test('infra defaults: terraform without a profile drops the Terragrunt rules and names no account', () => {
  const root = teamWith(
    '[team]\nname = "Big Co"\nprefix = "BC"\n[roles]\nenabled = ["code"]\n[infra]\ntool = "terraform"\n',
  );
  const config = loadTeam(root);
  assert.equal(config.infra.name_prefix, 'bc-');
  assert.equal(config.infra.project_tag, 'big-co');
  const rules =
    planFiles(config).files.find((f) => f.path === 'roles/code/.rules/infra.md')?.content ?? '';
  assert.match(rules, /terraform plan -out=tfplan/);
  assert.doesNotMatch(rules, /Terragrunt cache|--profile|owns infrastructure/);
  assert.match(rules, /the team's profile and region/);
  assert.throws(() => loadTeam(teamWith(`${MINIMAL}[infra]\ntool = "pulumi"\n`)), /infra\.tool/);
});
