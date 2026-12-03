import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isIsoTime, loadBoard, validate } from '../../src/board/schema.ts';
import { ConfigError } from '../../src/errors.ts';
import { ITEM, makeBoard, PERSON, SHIPPED, validBoard } from './helpers.ts';

test('a valid board has no problems and loads in file-name order with ids', () => {
  const dir = validBoard();
  assert.deepEqual(validate(dir), []);
  const data = loadBoard(dir);
  assert.deepEqual(
    data.items.map((item) => item.id),
    ['billing-page', 'sign-up-flow'],
  );
  assert.equal(data.people[0]?.name, 'Alex');
  assert.equal(data.site.title, 'Acme in flight');
});

test('missing folders and a missing board are reported', () => {
  assert.deepEqual(validate('/nonexistent/board-dir'), [
    'missing board folder /nonexistent/board-dir',
  ]);
  const dir = validBoard();
  const problems = validate(`${dir}/items`);
  assert.ok(problems.includes('missing folder people/'));
  assert.ok(problems.includes('missing folder items/'));
});

test('every problem in every file is reported, not just the first', () => {
  const dir = makeBoard({
    'items/Bad Name.json': ITEM,
    'items/broken.json': '{ not json',
    'items/array.json': '[]',
    'items/empty.json': {},
    'items/wrong-types.json': { ...ITEM, bugs: 'bug-1', detail: 3, updated: 'yesterday' },
    'items/stage.json': { ...ITEM, stage: 'review' },
    'items/unshipped.json': { ...ITEM, stage: 'production' },
    'items/bad-shipped.json': { ...SHIPPED, shipped: 'last week' },
    'people/nameless.json': { now: 'busy', updated: 'monday', waiting_on_them: [1] },
    'site.json': { title: 5, time_zone: 'Mars/Olympus' },
    '.gitkeep': '',
  });
  const problems = validate(dir);
  const expected = [
    "site.json: 'title' must be a string",
    "site.json: 'time_zone' 'Mars/Olympus' is not an IANA time zone",
    "people/nameless.json: 'name' is required",
    "people/nameless.json: 'updated' must be an ISO time like 2026-12-01T18:31:00Z, or null",
    "people/nameless.json: 'now' must be a list of short lines",
    "people/nameless.json: 'waiting_on_them' must be a list of short lines",
    'items/Bad Name.json: file names are lowercase-with-hyphens .json',
    'items/array.json: must be a JSON object',
    "items/bad-shipped.json: 'shipped' must be an ISO date like 2026-12-01",
    "items/empty.json: 'title' is required",
    "items/empty.json: 'stage' is required",
    "items/empty.json: 'updated' is required",
    "items/empty.json: 'updated_by' is required",
    'items/stage.json: stage must be one of proposed, local, dev, staging, production, parked',
    "items/unshipped.json: a production item needs 'shipped' (a date) and may add 'commit'",
    "items/wrong-types.json: 'detail' must be a string",
    "items/wrong-types.json: 'updated' must be an ISO time like 2026-12-01T18:31:00Z",
    `items/wrong-types.json: 'bugs' must be a list of strings like ["bug-12"]`,
  ];
  for (const line of expected)
    assert.ok(problems.includes(line), `missing: ${line}\n${problems.join('\n')}`);
  assert.ok(problems.some((line) => line.startsWith('items/broken.json: not valid JSON')));
  assert.equal(problems.length, expected.length + 1);
});

test('custom stages replace the defaults, and the done stage needs shipped', () => {
  const dir = makeBoard({
    'items/a.json': { ...ITEM, stage: 'review' },
    'items/b.json': { ...ITEM, stage: 'live' },
    'items/c.json': { ...ITEM, stage: 'staging' },
    'people/alex.json': PERSON,
  });
  const stages = ['todo', 'review', 'live'];
  assert.deepEqual(validate(dir, { stages, doneStage: 'live' }), [
    "items/b.json: a live item needs 'shipped' (a date) and may add 'commit'",
    'items/c.json: stage must be one of todo, review, live',
  ]);
});

test('bad stage options are reported', () => {
  const dir = validBoard();
  const problems = validate(dir, { stages: ['todo', 'Todo', 'todo'], parkedStage: 'shelf' });
  assert.ok(problems.includes("stages: 'Todo' is not lowercase-with-hyphens"));
  assert.ok(problems.includes('stages: duplicates'));
  assert.ok(problems.includes("stages: the done stage 'production' is not one of the stages"));
  assert.ok(problems.includes("stages: the parked stage 'shelf' is not one of the stages"));
  assert.ok(validate(dir, { stages: [] }).includes('stages: at least one stage is required'));
});

test('a person never written (updated null) is valid', () => {
  const dir = validBoard({ 'people/sam.json': { name: 'Sam', updated: null, updated_by: null } });
  assert.deepEqual(validate(dir), []);
});

test('loadBoard throws ConfigError carrying every problem', () => {
  const dir = validBoard({ 'items/x.json': {} });
  assert.throws(
    () => loadBoard(dir),
    (error: unknown) => error instanceof ConfigError && error.problems.length === 4,
  );
});

test('isIsoTime accepts dates and date-times and rejects the rest', () => {
  for (const ok of [
    '2026-12-01',
    '2026-12-01T18:31:00Z',
    '2026-12-01T18:31Z',
    '2026-12-01T18:31:00.5+01:00',
  ]) {
    assert.ok(isIsoTime(ok), ok);
  }
  for (const bad of ['', '12/01/2026', '2026-13-45', 'now', 5, null])
    assert.ok(!isIsoTime(bad), String(bad));
});
