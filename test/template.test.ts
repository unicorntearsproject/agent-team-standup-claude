import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderTemplate, type TemplateContext } from '../src/template.ts';

function context(conditions: Record<string, boolean> = {}): TemplateContext {
  return {
    values: { team: { name: 'Acme' }, list: ['a', 'b'], 'owner.cap': 'Alex' },
    roleName: (id) => `ACME ${id}`,
    condition: (name) => {
      if (!(name in conditions)) throw new Error(`unknown condition ${name}`);
      return conditions[name] === true;
    },
  };
}

test('inserts values, dotted keys, lists and role names', () => {
  const out = renderTemplate('{{team.name}} {{owner.cap}} {{list}} {{role:qa}}', context());
  assert.equal(out, 'Acme Alex a, b `ACME qa`');
});

test('a block tag alone on its line leaves no blank line behind', () => {
  const text = 'one\n{{#if x}}\ntwo\n{{/if}}\nthree\n';
  assert.equal(renderTemplate(text, context({ x: true })), 'one\ntwo\nthree\n');
  assert.equal(renderTemplate(text, context({ x: false })), 'one\nthree\n');
});

test('inline blocks, else and nesting', () => {
  const ctx = context({ a: true, b: false });
  assert.equal(
    renderTemplate('x{{#if a}} A{{#if b}} B{{else}} notB{{/if}}{{/if}}.', ctx),
    'x A notB.',
  );
  assert.equal(renderTemplate('{{#if b}}yes{{else}}no{{/if}}', ctx), 'no');
});

test('unknown values and unbalanced blocks are errors', () => {
  assert.throws(() => renderTemplate('{{nope}}', context()), /unknown value \{\{nope\}\}/);
  assert.throws(() => renderTemplate('{{#if a}}', context({ a: true })), /never closed/);
  assert.throws(() => renderTemplate('{{/if}}', context()), /without/);
  assert.throws(() => renderTemplate('{{else}}', context()), /without/);
});
