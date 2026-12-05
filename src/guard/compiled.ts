/**
 * Loads a compiled guard policy (the JSON that `ats prepare` writes) and checks it fully,
 * because the hook trusts it on every command. Any problem is an error listing all of
 * them; the hook then fails closed rather than guess.
 */
import { readFileSync } from 'node:fs';
import { ConfigError } from '../errors.ts';
import { COMPILED_FORMAT, type CompiledPolicy, type CompiledRule } from './types.ts';
import { compiledRule, isRecord, kind, type Problems, regex, text, textList } from './validate.ts';

function checkRule(raw: unknown, where: string, problems: Problems): CompiledRule | undefined {
  if (!isRecord(raw)) {
    problems.push(`${where} must be an object`);
    return undefined;
  }
  if (raw.prompt !== null && typeof raw.prompt !== 'string') {
    problems.push(`${where}.prompt must be a string or null`);
  }
  const rule: CompiledRule = {
    id: text(raw.id, `${where}.id`, problems),
    pack: text(raw.pack, `${where}.pack`, problems),
    kind: kind(raw.kind, `${where}.kind`, problems),
    pattern: text(raw.pattern, `${where}.pattern`, problems),
    prompt: typeof raw.prompt === 'string' ? raw.prompt : null,
    settings: textList(raw.settings, `${where}.settings`, problems),
    reason: text(raw.reason, `${where}.reason`, problems),
  };
  compiledRule(rule, where, problems);
  return rule;
}

/** Checks parsed JSON is a compiled policy. Throws `ConfigError` listing every problem. */
export function checkCompiledPolicy(data: unknown, source: string): CompiledPolicy {
  const problems: Problems = [];
  if (!isRecord(data)) throw new ConfigError(source, ['the policy must be a JSON object']);
  if (data.format !== COMPILED_FORMAT) {
    problems.push(`format is ${JSON.stringify(data.format)}, expected ${COMPILED_FORMAT}`);
  }
  const rules: CompiledRule[] = [];
  if (Array.isArray(data.rules)) {
    data.rules.forEach((raw, index) => {
      const rule = checkRule(raw, `rules[${index}]`, problems);
      if (rule) rules.push(rule);
    });
  } else {
    problems.push('rules must be a list');
  }
  const policy: CompiledPolicy = {
    format: COMPILED_FORMAT,
    packs: textList(data.packs, 'packs', problems),
    where: textList(data.where, 'where', problems),
    undo: text(data.undo, 'undo', problems),
    deny: textList(data.deny, 'deny', problems),
    delete_roots:
      data.delete_roots === undefined ? [] : textList(data.delete_roots, 'delete_roots', problems),
    rules,
  };
  if (policy.where.length === 0) problems.push('where must name at least one place');
  regex(policy.undo, 'undo', problems);
  if (problems.length > 0) throw new ConfigError(source, problems);
  return policy;
}

/** Reads and checks a compiled policy file. Throws `ConfigError` on any problem. */
export function loadCompiledPolicy(file: string): CompiledPolicy {
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new ConfigError(file, [(error as Error).message]);
  }
  return checkCompiledPolicy(data, file);
}
