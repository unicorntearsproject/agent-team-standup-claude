import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildPage, renderBoard, scriptSafeJson, TEMPLATE_URL } from '../../src/board/render.ts';
import { loadBoard } from '../../src/board/schema.ts';
import { ConfigError } from '../../src/errors.ts';
import { ITEM, NOW, validBoard } from './helpers.ts';

const DATA_BLOCK = /<script id="board-data" type="application\/json">(.*?)<\/script>/s;

function embedded(page: string): Record<string, unknown> {
  const match = DATA_BLOCK.exec(page);
  assert.ok(match?.[1], 'the page has a data block');
  return JSON.parse(match[1]) as Record<string, unknown>;
}

test('renderBoard writes index.html deterministically for a fixed now', () => {
  const board = validBoard();
  const out = mkdtempSync(join(tmpdir(), 'ats-board-out-'));
  const first = renderBoard({ boardDir: board, out, now: NOW });
  assert.equal(first, join(out, 'index.html'));
  const page = readFileSync(first, 'utf8');
  renderBoard({ boardDir: board, out, now: NOW });
  assert.equal(readFileSync(first, 'utf8'), page);
  const data = embedded(page);
  assert.equal(data.generated, '2026-12-02T12:00:00Z');
  assert.deepEqual(data.envs, {});
  const config = data.config as {
    stages: { key: string; label: string }[];
    done: string;
    parked: string;
  };
  assert.deepEqual(
    config.stages.map((stage) => stage.key),
    ['proposed', 'local', 'dev', 'staging', 'production', 'parked'],
  );
  assert.equal(config.done, 'production');
  assert.equal(config.parked, 'parked');
  assert.ok(!page.includes('/*BOARD_DATA*/'));
});

test('envs, custom stages and site stage labels reach the page data', () => {
  const board = validBoard({
    'site.json': { stages: { review: { label: 'In review', hint: 'Two pairs of eyes' } } },
    'items/billing-page.json': { ...ITEM, stage: 'live', shipped: '2026-12-01' },
    'items/sign-up-flow.json': { ...ITEM, stage: 'review' },
  });
  const template = readFileSync(TEMPLATE_URL, 'utf8');
  const data = loadBoard(board, { stages: ['review', 'live'], doneStage: 'live' });
  const page = buildPage(template, data, {
    stages: ['review', 'live'],
    doneStage: 'live',
    envs: { production: { commit: 'abc1234', since: '2026-12-01' } },
    now: NOW,
  });
  const out = embedded(page);
  assert.deepEqual(out.envs, { production: { commit: 'abc1234', since: '2026-12-01' } });
  assert.deepEqual((out.config as { stages: unknown }).stages, [
    { key: 'review', label: 'In review', hint: 'Two pairs of eyes' },
    { key: 'live', label: 'Live', hint: '' },
  ]);
  assert.equal((out.config as { parked: unknown }).parked, null);
});

test('data cannot break out of the script block', () => {
  const evil = '</script><img src=x onerror=alert(1)><!--<script>';
  const board = validBoard({
    'items/sign-up-flow.json': { ...ITEM, title: evil, detail: "$& $` $' \u2028" },
  });
  const out = mkdtempSync(join(tmpdir(), 'ats-board-out-'));
  const page = readFileSync(renderBoard({ boardDir: board, out, now: NOW }), 'utf8');
  const block = DATA_BLOCK.exec(page)?.[1] ?? '';
  assert.ok(!block.includes('<'), 'no raw < inside the data block');
  assert.ok(!page.includes('<img src=x'));
  const items = embedded(page).items as { title: string; detail: string }[];
  const item = items.find((entry) => entry.title === evil);
  assert.ok(item, 'the title round-trips exactly');
  assert.equal(item.detail, "$& $` $' \u2028");
  assert.equal(page.match(/<\/script>/g)?.length, 2, 'only the template closes script elements');
});

test('the page script never puts data into innerHTML', () => {
  const template = readFileSync(TEMPLATE_URL, 'utf8');
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(template));
});

test('scriptSafeJson escapes < and line separators', () => {
  assert.equal(scriptSafeJson({ a: '</x>\u2028' }), '{"a":"\\u003c/x>\\u2028"}');
});

test('rendering an invalid board throws ConfigError and writes nothing', () => {
  const board = validBoard({ 'items/x.json': { title: 'x' } });
  const out = mkdtempSync(join(tmpdir(), 'ats-board-out-'));
  assert.throws(() => renderBoard({ boardDir: board, out, now: NOW }), ConfigError);
  assert.throws(() => readFileSync(join(out, 'index.html')));
});

test('a template without the data marker is refused', () => {
  const board = validBoard();
  assert.throws(() => buildPage('<html></html>', loadBoard(board)), /BOARD_DATA/);
});
