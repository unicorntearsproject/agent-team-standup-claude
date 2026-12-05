import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import { ConfigError } from '../../src/errors.ts';
import { compilePolicy } from '../../src/guard/compile.ts';
import { underRoot } from '../../src/guard/delete-roots.ts';

// Symlinks are never made in /tmp (a RAM disk shared with other projects), so this test's
// files live in the repo's git-ignored .test-tmp/ and are removed afterwards.
const base = resolve(import.meta.dirname, '..', '..', '.test-tmp');
mkdirSync(base, { recursive: true });
const dir = mkdtempSync(join(base, 'roots-'));
after(() => rmSync(dir, { recursive: true, force: true }));

test('a symlink inside a root that points outside it does not pass', () => {
  const root = join(dir, 'scratch');
  const outside = join(dir, 'precious');
  mkdirSync(join(root, 'real'), { recursive: true });
  mkdirSync(outside);
  symlinkSync(outside, join(root, 'link'));
  assert.equal(underRoot(join(root, 'real'), [root], undefined), true);
  assert.equal(underRoot(join(root, 'not-made-yet', 'x'), [root], undefined), true);
  assert.equal(underRoot(`${join(root, 'link')}/`, [root], undefined), false);
  assert.equal(underRoot(join(root, 'link', 'x'), [root], undefined), false);
});

test('a delete root may not hold the team folder or a project, but may sit inside one', () => {
  const team = '/srv/acme/team';
  const project = '/srv/acme/web';
  const compile = (roots: string[]) => compilePolicy({ delete_roots: roots }, [team, project]);
  assert.throws(
    () => compile(['/srv/acme']),
    (error: unknown) => {
      assert.ok(error instanceof ConfigError);
      assert.match(
        error.problems.join('\n'),
        /holds the home folder, the team or one of its projects/,
      );
      return true;
    },
  );
  assert.throws(() => compile(['/srv/acme/web']), ConfigError);
  assert.deepEqual(compile(['/srv/acme/web/out/', '/srv/acme/web/out']).delete_roots, [
    '/srv/acme/web/out',
  ]);
});
