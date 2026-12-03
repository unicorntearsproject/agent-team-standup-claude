import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  createEnvsAdapter,
  ecsAdapter,
  fileAdapter,
  imageTag,
  parseEnvs,
} from '../../src/board/envs.ts';
import { ConfigError, UsageError } from '../../src/errors.ts';
import { fakeRunner } from './helpers.ts';

function ecsResponses(args: readonly string[]) {
  if (args[1] === 'describe-services') {
    const cluster = args[args.indexOf('--cluster') + 1];
    if (cluster === 'acme-broken') return { code: 254, stderr: 'ClusterNotFoundException' };
    const service =
      cluster === 'acme-blue-green'
        ? {
            taskDefinition: 'web:1',
            taskSets: [
              { status: 'ACTIVE', taskDefinition: 'web:1' },
              { status: 'PRIMARY', taskDefinition: 'web:9' },
            ],
          }
        : { taskDefinition: 'web:7' };
    return { stdout: JSON.stringify({ services: [service] }) };
  }
  const definition = args[args.indexOf('--task-definition') + 1];
  return {
    stdout: JSON.stringify({
      taskDefinition: {
        registeredAt: definition === 'web:9' ? 1764547200 : '2026-12-01T10:00:00-05:00',
        containerDefinitions: [
          { name: 'sidecar', image: 'proxy:1.2' },
          {
            name: 'app',
            image: `registry.example:5000/acme/web:${definition === 'web:9' ? 'f00dbab' : 'abc1234'}`,
          },
        ],
      },
    }),
  };
}

test('ecs adapter reads each service image tag through the runner', async () => {
  const { runner, calls } = fakeRunner(ecsResponses);
  const adapter = ecsAdapter({
    profile: 'acme',
    region: 'us-east-1',
    runner,
    targets: [
      { env: 'production', cluster: 'acme-production', service: 'web', container: 'app' },
      { env: 'staging', cluster: 'acme-blue-green', service: 'web', container: 'app' },
      { env: 'dev', cluster: 'acme-broken', service: 'web' },
    ],
  });
  assert.deepEqual(await adapter.read(), {
    production: { commit: 'abc1234', since: '2026-12-01' },
    staging: { commit: 'f00dbab', since: '2025-12-01' },
    dev: { note: 'could not be read' },
  });
  assert.deepEqual(calls[0]?.args, [
    'ecs',
    'describe-services',
    '--cluster',
    'acme-production',
    '--services',
    'web',
    '--profile',
    'acme',
    '--region',
    'us-east-1',
    '--output',
    'json',
  ]);
  assert.equal(calls[1]?.args[3], 'web:7');
  assert.equal(calls[3]?.args[3], 'web:9', 'the PRIMARY task set wins');
});

test('ecs adapter defaults to the first container', async () => {
  const { runner } = fakeRunner(ecsResponses);
  const adapter = ecsAdapter({
    runner,
    targets: [{ env: 'dev', cluster: 'acme-dev', service: 'web' }],
  });
  assert.deepEqual(await adapter.read(), { dev: { commit: '1.2', since: '2026-12-01' } });
});

test('ecs adapter refuses names that could be read as options', () => {
  const { runner } = fakeRunner();
  assert.throws(
    () => ecsAdapter({ runner, targets: [{ env: 'x', cluster: '--debug', service: 'web' }] }),
    UsageError,
  );
  assert.throws(() => ecsAdapter({ runner, region: 'nowhere', targets: [] }), UsageError);
});

test('imageTag handles tags, registry ports and digests', () => {
  assert.equal(imageTag('acme/web:abc1234'), 'abc1234');
  assert.equal(imageTag('registry.example:5000/acme/web'), 'unknown');
  assert.equal(imageTag('acme/web@sha256:0123456789abcdef0123'), 'sha256:0123456789ab');
});

test('file adapter reads envs JSON and rejects bad shapes', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ats-envs-'));
  const file = join(dir, 'envs.json');
  writeFileSync(
    file,
    JSON.stringify({ production: { commit: 'abc1234', since: '2026-12-01', extra: 1 } }),
  );
  assert.deepEqual(await fileAdapter(file).read(), {
    production: { commit: 'abc1234', since: '2026-12-01' },
  });
  assert.deepEqual(await createEnvsAdapter({ adapter: 'file', path: file }).read(), {
    production: { commit: 'abc1234', since: '2026-12-01' },
  });
  assert.throws(() => parseEnvs('x', []), ConfigError);
  assert.throws(
    () => parseEnvs('x', { dev: 'abc', prod: { commit: 5 } }),
    (error: unknown) => error instanceof ConfigError && error.problems.length === 2,
  );
});
