import assert from 'node:assert/strict';
import { test } from 'node:test';
import { publish, publishCommands } from '../../src/board/publish.ts';
import { formatCommand } from '../../src/board/runner.ts';
import { UsageError } from '../../src/errors.ts';
import { fakeRunner } from './helpers.ts';

const TARGET = {
  file: '/work/out/index.html',
  bucket: 'acme-inflight-board',
  prefix: 'in-flight',
  profile: 'acme',
  region: 'us-east-1',
};

test('publishCommands builds the s3 cp argument list', () => {
  assert.deepEqual(publishCommands(TARGET), [
    [
      'aws',
      's3',
      'cp',
      '/work/out/index.html',
      's3://acme-inflight-board/in-flight/index.html',
      '--profile',
      'acme',
      '--region',
      'us-east-1',
      '--content-type',
      'text/html; charset=utf-8',
      '--cache-control',
      'max-age=60',
    ],
  ]);
});

test('a distribution adds a CloudFront invalidation; profile and region are optional', () => {
  const commands = publishCommands({
    file: 'index.html',
    bucket: 'acme-board',
    prefix: 'a/b',
    distribution: 'E2ABCDEF123456',
  });
  assert.deepEqual(commands[1], [
    'aws',
    'cloudfront',
    'create-invalidation',
    '--distribution-id',
    'E2ABCDEF123456',
    '--paths',
    '/a/b/*',
  ]);
  assert.ok(!commands[0]?.includes('--profile'));
});

test('values that could be read as options or paths are refused', () => {
  for (const bad of [
    { bucket: '--recursive' },
    { bucket: 'Acme_Bucket' },
    { prefix: '/in-flight' },
    { prefix: 'in-flight/' },
    { prefix: '../up' },
    { prefix: '-x' },
    { profile: '--debug' },
    { region: 'mars' },
    { distribution: 'e2-lower' },
  ]) {
    assert.throws(() => publishCommands({ ...TARGET, ...bad }), UsageError, JSON.stringify(bad));
  }
});

test('publish runs each command through the runner as an argument array', async () => {
  const { runner, calls } = fakeRunner();
  const code = await publish({ ...TARGET, distribution: 'E2ABCDEF123456', runner });
  assert.equal(code, 0);
  assert.equal(calls.length, 2);
  assert.equal(calls[0]?.command, 'aws');
  assert.deepEqual(calls[0]?.args.slice(0, 2), ['s3', 'cp']);
  assert.deepEqual(calls[1]?.args.slice(0, 2), ['cloudfront', 'create-invalidation']);
});

test('a failed upload stops before the invalidation and returns 1', async () => {
  const { runner, calls } = fakeRunner(() => ({ code: 1, stderr: 'AccessDenied' }));
  assert.equal(await publish({ ...TARGET, distribution: 'E2ABCDEF123456', runner }), 1);
  assert.equal(calls.length, 1);
});

test('dry run prints the commands and runs nothing', async () => {
  const { runner, calls } = fakeRunner();
  const written: string[] = [];
  const original = process.stdout.write.bind(process.stdout);
  process.stdout.write = ((chunk: string) => {
    written.push(chunk);
    return true;
  }) as typeof process.stdout.write;
  try {
    assert.equal(await publish({ ...TARGET, dryRun: true, runner }), 0);
  } finally {
    process.stdout.write = original;
  }
  assert.equal(calls.length, 0);
  assert.equal(written.join(''), `${formatCommand(publishCommands(TARGET)[0] ?? [])}\n`);
  assert.match(written.join(''), /--content-type 'text\/html; charset=utf-8'/);
});
