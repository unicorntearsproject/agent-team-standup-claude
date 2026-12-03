import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { run } from '../../src/board/command.ts';
import { ConfigError, UsageError } from '../../src/errors.ts';
import { fakeRunner, validBoard } from './helpers.ts';

/** Runs `fn` with stdout and stderr captured. */
async function quiet<T>(
  fn: () => Promise<T>,
): Promise<{ result: T; stdout: string; stderr: string }> {
  const out: string[] = [];
  const err: string[] = [];
  const original = {
    out: process.stdout.write.bind(process.stdout),
    err: process.stderr.write.bind(process.stderr),
  };
  process.stdout.write = ((chunk: string) => out.push(chunk) > 0) as typeof process.stdout.write;
  process.stderr.write = ((chunk: string) => err.push(chunk) > 0) as typeof process.stderr.write;
  try {
    return { result: await fn(), stdout: out.join(''), stderr: err.join('') };
  } finally {
    process.stdout.write = original.out;
    process.stderr.write = original.err;
  }
}

test('usage errors throw UsageError', async () => {
  const cases = [
    [],
    ['deploy'],
    ['check', 'extra'],
    ['check', '--nope'],
    ['check', '--stages', ' , '],
    ['publish', '--board', 'b'],
    ['publish', '--bucket', 'acme-board'],
    ['publish', '--bucket', 'acme-board', '--prefix', '/bad/'],
  ];
  for (const args of cases) await assert.rejects(run(args), UsageError, args.join(' '));
});

test('--help prints usage and exits 0', async () => {
  const { result, stdout } = await quiet(() => run(['--help']));
  assert.equal(result, 0);
  assert.match(stdout, /Usage: ats board/);
});

test('check exits 0 on a valid board and 1 with every problem listed', async () => {
  const good = await quiet(() => run(['check', '--board', validBoard()]));
  assert.equal(good.result, 0);
  assert.equal(good.stdout, 'board: data OK\n');
  const bad = await quiet(() => run(['check', '--board', validBoard({ 'items/x.json': {} })]));
  assert.equal(bad.result, 1);
  assert.equal(bad.stderr.split('\n').filter(Boolean).length, 4);
});

test('check honours --stages and --done', async () => {
  const board = validBoard();
  const { result } = await quiet(() =>
    run(['check', '--board', board, '--stages', 'staging,live', '--done', 'live']),
  );
  assert.equal(result, 1, 'production is no longer a stage');
});

test('render writes the page with envs from a file', async () => {
  const out = mkdtempSync(join(tmpdir(), 'ats-board-out-'));
  const envs = join(out, 'envs.json');
  writeFileSync(envs, JSON.stringify({ dev: { commit: 'abc1234' } }));
  const { result } = await quiet(() =>
    run(['render', '--board', validBoard(), '--out', out, '--envs', envs]),
  );
  assert.equal(result, 0);
  assert.match(
    readFileSync(join(out, 'index.html'), 'utf8'),
    /"envs":\{"dev":\{"commit":"abc1234"\}\}/,
  );
});

test('render runs an ecs adapter setting through the injected runner', async () => {
  const out = mkdtempSync(join(tmpdir(), 'ats-board-out-'));
  const envs = join(out, 'envs.json');
  writeFileSync(
    envs,
    JSON.stringify({
      adapter: 'ecs',
      targets: [{ env: 'dev', cluster: 'acme-dev', service: 'web' }],
    }),
  );
  const { runner, calls } = fakeRunner((args) =>
    args[1] === 'describe-services'
      ? { stdout: '{"services":[{"taskDefinition":"web:3"}]}' }
      : { stdout: '{"taskDefinition":{"containerDefinitions":[{"image":"acme/web:abc1234"}]}}' },
  );
  const { result } = await quiet(() =>
    run(['render', '--board', validBoard(), '--out', out, '--envs', envs], runner),
  );
  assert.equal(result, 0);
  assert.equal(calls.length, 2);
  assert.match(readFileSync(join(out, 'index.html'), 'utf8'), /"dev":\{"commit":"abc1234"\}/);
});

test('an unknown adapter setting is a ConfigError', async () => {
  const out = mkdtempSync(join(tmpdir(), 'ats-board-out-'));
  const envs = join(out, 'envs.json');
  writeFileSync(envs, JSON.stringify({ adapter: 'k8s' }));
  await assert.rejects(
    quiet(() => run(['render', '--board', validBoard(), '--out', out, '--envs', envs])),
    ConfigError,
  );
});

test('publish --dry-run renders, then prints the aws commands without running them', async () => {
  const out = mkdtempSync(join(tmpdir(), 'ats-board-out-'));
  const { runner, calls } = fakeRunner();
  const args = [
    'publish',
    '--board',
    validBoard(),
    '--out',
    out,
    '--bucket',
    'acme-board',
    '--prefix',
    'in-flight',
  ];
  const { result, stdout } = await quiet(() =>
    run([...args, '--distribution', 'E2ABCDEF123456', '--dry-run'], runner),
  );
  assert.equal(result, 0);
  assert.equal(calls.length, 0);
  assert.match(stdout, /aws s3 cp .*index\.html s3:\/\/acme-board\/in-flight\/index\.html/);
  assert.match(stdout, /aws cloudfront create-invalidation --distribution-id E2ABCDEF123456/);
});

test('publish does not upload a board that does not validate', async () => {
  const out = mkdtempSync(join(tmpdir(), 'ats-board-out-'));
  const { runner, calls } = fakeRunner();
  const board = validBoard({ 'items/x.json': {} });
  const { result } = await quiet(() =>
    run(
      [
        'publish',
        '--board',
        board,
        '--out',
        out,
        '--bucket',
        'acme-board',
        '--prefix',
        'in-flight',
      ],
      runner,
    ),
  );
  assert.equal(result, 1);
  assert.equal(calls.length, 0);
});
