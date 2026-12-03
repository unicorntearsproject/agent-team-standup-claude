import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Git } from '../src/hub/git.ts';
import { syncHub } from '../src/hub/sync.ts';

/** A bare "remote" with a seeded main branch, and two clones standing in for two machines. */
function twoMachines(): { a: string; b: string } {
  const base = mkdtempSync(join(tmpdir(), 'ats-hub-'));
  const remote = join(base, 'remote.git');
  new Git(base).text('init', '-q', '--bare', '-b', 'main', remote);
  const clone = (name: string) => {
    const dir = join(base, name);
    new Git(base).text('clone', '-q', remote, dir);
    const git = new Git(dir);
    git.text('config', 'user.name', name);
    git.text('config', 'user.email', `${name}@example.com`);
    git.text('config', 'commit.gpgsign', 'false');
    return dir;
  };
  const a = clone('a');
  mkdirSync(join(a, 'wiki', 'topic'), { recursive: true });
  writeFileSync(join(a, 'wiki', 'index.md'), '# Index\n');
  writeFileSync(join(a, 'wiki', 'log.md'), 'start\n');
  writeFileSync(join(a, 'wiki', 'topic', 'page.md'), 'original\n');
  const git = new Git(a);
  git.text('add', '-A');
  git.text('commit', '-q', '-m', 'seed');
  git.text('push', '-q', 'origin', 'HEAD:main');
  return { a, b: clone('b') };
}

const sync = (dir: string, rebuild?: (dir: string) => boolean) =>
  syncHub({ dir, branch: 'main', remote: 'origin', host: 'test', ...(rebuild ? { rebuild } : {}) });

test('local changes are committed and pushed; the other machine pulls them', () => {
  const { a, b } = twoMachines();
  writeFileSync(join(a, 'wiki', 'topic', 'new.md'), 'hello\n');
  assert.equal(sync(a).code, 0);
  const result = sync(b);
  assert.equal(result.code, 0);
  assert.match(result.message, /^in sync at [0-9a-f]+$/);
  assert.equal(readFileSync(join(b, 'wiki', 'topic', 'new.md'), 'utf8'), 'hello\n');
});

test('log clashes keep both sides, index clashes take the remote and rebuild', () => {
  const { a, b } = twoMachines();
  writeFileSync(join(a, 'wiki', 'log.md'), 'start\nfrom a\n');
  writeFileSync(join(a, 'wiki', 'index.md'), '# Index\n- a\n');
  assert.equal(sync(a).code, 0);
  writeFileSync(join(b, 'wiki', 'log.md'), 'start\nfrom b\n');
  writeFileSync(join(b, 'wiki', 'index.md'), '# Index\n- b\n');
  let rebuilt = 0;
  const result = sync(b, (dir) => {
    rebuilt++;
    writeFileSync(join(dir, 'wiki', 'index.md'), '# Index\n- a\n- b\n');
    return true;
  });
  assert.equal(result.code, 0, result.message);
  assert.equal(rebuilt, 1);
  const log = readFileSync(join(b, 'wiki', 'log.md'), 'utf8');
  assert.match(log, /from a/);
  assert.match(log, /from b/);
  assert.equal(readFileSync(join(b, 'wiki', 'index.md'), 'utf8'), '# Index\n- a\n- b\n');
  assert.equal(sync(a).code, 0);
  assert.equal(readFileSync(join(a, 'wiki', 'index.md'), 'utf8'), '# Index\n- a\n- b\n');
});

test('a failed rebuild still syncs, with a warning', () => {
  const { a, b } = twoMachines();
  writeFileSync(join(a, 'wiki', 'index.md'), '# Index\n- a\n');
  sync(a);
  writeFileSync(join(b, 'wiki', 'index.md'), '# Index\n- b\n');
  const result = sync(b, () => false);
  assert.equal(result.code, 0);
  assert.match(result.message, /WARNING: index rebuild failed/);
});

test('a clash in a page people write aborts, keeps local commits and pushes nothing', () => {
  const { a, b } = twoMachines();
  writeFileSync(join(a, 'wiki', 'topic', 'page.md'), 'from a\n');
  sync(a);
  writeFileSync(join(b, 'wiki', 'topic', 'page.md'), 'from b\n');
  const result = sync(b);
  assert.equal(result.code, 2);
  assert.match(result.message, /CONFLICT .*wiki\/topic\/page\.md/);
  const git = new Git(b);
  assert.equal(git.text('log', '-1', '--format=%s'), 'hub: sync 1 file(s) from test');
  assert.equal(readFileSync(join(b, 'wiki', 'topic', 'page.md'), 'utf8'), 'from b\n');
});

test('a missing checkout is an error, not a crash', () => {
  const result = syncHub({
    dir: join(tmpdir(), 'ats-no-such-hub'),
    branch: 'main',
    remote: 'origin',
  });
  assert.equal(result.code, 1);
});
