/**
 * Runs every line of `cases.tsv` through the real hook entry (`guardHook`), with the
 * case's compiled policy written to a file, and checks the outcome: ok (exit 0, no
 * output), ASK (exit 0, ask JSON on stdout), BLOCK (exit 2) or ERROR (compile fails).
 */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { ConfigError } from '../../src/errors.ts';
import { guardHook } from '../../src/guard/command.ts';
import { compilePolicy } from '../../src/guard/compile.ts';
import { loadFrameworkPolicy } from '../../src/guard/framework.ts';
import type { TeamGuardConfig } from '../../src/guard/types.ts';

const GOOD_DESCRIPTION = 'Test: change something on dev. It can be undone.';
const dir = mkdtempSync(join(tmpdir(), 'ats-guard-cases-'));
after(() => rmSync(dir, { recursive: true, force: true }));

interface Case {
  line: number;
  expected: string;
  tool: string;
  description: string;
  team: TeamGuardConfig;
  policy?: string;
  cwd?: string;
  tmpdir?: string;
  stdin: boolean;
  command: string;
}

function parseLine(raw: string, line: number): Case {
  const columns = raw.split('\t');
  const expected = columns[0] ?? '';
  const command = columns.length > 1 ? (columns.at(-1) ?? '') : '';
  const item: Case = {
    line,
    expected,
    tool: 'Bash',
    description: GOOD_DESCRIPTION,
    team: { packs: Object.keys(loadFrameworkPolicy().packs) },
    stdin: false,
    command,
  };
  for (const option of columns.slice(1, -1)) {
    if (option === 'PowerShell') item.tool = 'PowerShell';
    else if (option === 'STDIN') item.stdin = true;
    else if (option.startsWith('DESC:')) item.description = option.slice(5);
    else if (option === 'PACKS:default') item.team = {};
    else if (option.startsWith('PACKS:')) item.team = { packs: option.slice(6).split(',') };
    else if (option.startsWith('TEAM:')) item.team = JSON.parse(option.slice(5)) as TeamGuardConfig;
    else if (option.startsWith('POLICY:')) item.policy = option.slice(7);
    else if (option.startsWith('ROOTS:'))
      item.team = { ...item.team, delete_roots: option.slice(6).split(',') };
    else if (option.startsWith('CWD:')) item.cwd = option.slice(4);
    else if (option.startsWith('TMPDIR:')) item.tmpdir = option.slice(7);
    else throw new Error(`cases.tsv:${line}: unknown option ${option}`);
  }
  return item;
}

const policyFiles = new Map<string, string>();

function policyFile(item: Case): string {
  const key = item.policy ?? JSON.stringify(item.team);
  const known = policyFiles.get(key);
  if (known) return known;
  const file = join(dir, `policy-${policyFiles.size}.json`);
  const compiled = compilePolicy(item.policy ? {} : item.team);
  const content: Record<string, string> = {
    broken: '{not json',
    invalid: JSON.stringify({ ...compiled, rules: [{ ...compiled.rules[0], pattern: '(' }] }),
    stale: JSON.stringify({ ...compiled, format: 0 }),
  };
  if (item.policy === 'missing') return join(dir, 'no-such-policy.json');
  writeFileSync(file, item.policy ? (content[item.policy] ?? '') : JSON.stringify(compiled));
  policyFiles.set(key, file);
  return file;
}

async function outcome(item: Case): Promise<string> {
  if (item.expected === 'ERROR') {
    assert.throws(() => compilePolicy(item.team), ConfigError);
    return 'ERROR';
  }
  const stdin = item.stdin
    ? item.command
    : JSON.stringify({
        tool_name: item.tool,
        tool_input: { command: item.command, description: item.description },
        ...(item.cwd ? { cwd: item.cwd } : {}),
      });
  // The hook's TMPDIR is fixed per case, so the machine running the tests can't change results.
  const env = item.tmpdir ? { tmpdir: item.tmpdir } : {};
  const response = await guardHook(['--policy', policyFile(item)], stdin, env);
  if (response.code === 2) return 'BLOCK';
  assert.equal(response.code, 0);
  if (response.stdout === '') return 'ok';
  const decision = JSON.parse(response.stdout).hookSpecificOutput.permissionDecision;
  return decision === 'ask' ? 'ASK' : `unexpected stdout: ${response.stdout}`;
}

const lines = readFileSync(new URL('./cases.tsv', import.meta.url), 'utf8').split('\n');
const cases = lines
  .map((raw, index) => ({ raw, line: index + 1 }))
  .filter(({ raw }) => raw !== '' && !raw.startsWith('#'))
  .map(({ raw, line }) => parseLine(raw, line));

describe('guard cases.tsv', () => {
  for (const item of cases) {
    const label = `${item.line}: ${item.expected} ${item.tool === 'PowerShell' ? '[PowerShell] ' : ''}${item.command}`;
    test(label, async () => {
      assert.ok(['ok', 'ASK', 'BLOCK', 'ERROR'].includes(item.expected), 'bad expected value');
      assert.equal(await outcome(item), item.expected);
    });
  }
});
