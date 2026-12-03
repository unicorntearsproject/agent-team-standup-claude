import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const TEMPLATE = new URL(
  '../../modules/inflight-board/terraform/viewer-request.js.tftpl',
  import.meta.url,
);

/** Renders the Terraform template as `templatefile` would and returns its handler. */
function handler(cidrs: string[], enforce = true) {
  // Terraform's template placeholders, written as plain strings on purpose.
  const [cidrsVar, enforceVar, prefixVar] = ['allowed_cidrs', 'enforce', 'prefix'].map((n) =>
    ['$', '{', n, '}'].join(''),
  );
  const code = readFileSync(TEMPLATE, 'utf8')
    .replace(cidrsVar ?? '', JSON.stringify(cidrs))
    .replace(enforceVar ?? '', String(enforce))
    .replace(prefixVar ?? '', 'in-flight');
  assert.ok(!code.includes(['$', '{'].join('')), 'every template variable is filled');
  const context: { handler?: (event: unknown) => Record<string, unknown> } = {};
  runInNewContext(`${code}\nthis.handler = handler;`, context);
  const fn = context.handler;
  assert.ok(fn);
  return (ip: string, uri: string) => fn({ viewer: { ip }, request: { uri } });
}

test('the viewer function allows only the listed CIDRs', () => {
  const run = handler(['203.0.113.0/24', '198.51.100.7/32']);
  assert.equal(run('203.0.113.200', '/in-flight/index.html').uri, '/in-flight/index.html');
  assert.equal(run('198.51.100.7', '/in-flight/index.html').uri, '/in-flight/index.html');
  for (const ip of ['198.51.100.8', '203.0.114.1', '2001:db8::1', 'garbage', '']) {
    assert.equal(run(ip, '/in-flight/').statusCode, 403, ip);
  }
});

test('the viewer function serves index.html for the folder and redirects the root', () => {
  const run = handler(['0.0.0.0/0']);
  assert.equal(run('192.0.2.1', '/in-flight').uri, '/in-flight/index.html');
  assert.equal(run('192.0.2.1', '/in-flight/').uri, '/in-flight/index.html');
  const root = run('192.0.2.1', '/');
  assert.equal(root.statusCode, 302);
  assert.equal(JSON.stringify(root.headers), '{"location":{"value":"/in-flight/"}}');
});

test('with WAF enforcing, the function skips its own check', () => {
  const run = handler(['203.0.113.0/24'], false);
  assert.equal(run('192.0.2.1', '/in-flight/').uri, '/in-flight/index.html');
});
