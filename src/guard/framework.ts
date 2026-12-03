/**
 * Reads the framework's guard policy, `framework/guard/policy.toml`, the only home of the
 * guard's rules. The file sits two folders above this module both in `src/guard/` (tests)
 * and in `dist/guard/` (the built CLI), so one relative URL finds it in both.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'smol-toml';
import { ConfigError } from '../errors.ts';
import type { CompiledRule } from './types.ts';
import {
  compiledRule,
  isRecord,
  kind,
  type Problems,
  permissions,
  regex,
  text,
  textList,
} from './validate.ts';

/** The framework policy file. */
export const FRAMEWORK_POLICY = fileURLToPath(
  new URL('../../framework/guard/policy.toml', import.meta.url),
);

const FRAMEWORK_FORMAT = 1;

export interface FrameworkPolicy {
  defaultPacks: string[];
  /** Pack name to its one-line description, in file order. */
  packs: Record<string, string>;
  where: string[];
  undo: string;
  deny: string[];
  rules: CompiledRule[];
}

/**
 * Turns one raw rule table into a compiled rule, recording every problem. Shared with team
 * rules, which pass `pack = 'team'`. `prompted` defaults to true for ask rules; `prompt`
 * defaults to `pattern`.
 */
export function parseRule(
  raw: unknown,
  where: string,
  problems: Problems,
  pack?: string,
): CompiledRule | undefined {
  if (!isRecord(raw)) {
    problems.push(`${where} must be a table`);
    return undefined;
  }
  const ruleKind = kind(raw.kind, `${where}.kind`, problems);
  const pattern = text(raw.pattern, `${where}.pattern`, problems);
  if (raw.prompted !== undefined && typeof raw.prompted !== 'boolean') {
    problems.push(`${where}.prompted must be true or false`);
  }
  if (raw.prompt !== undefined) text(raw.prompt, `${where}.prompt`, problems);
  const prompted = ruleKind === 'ask' && raw.prompted !== false;
  const rule: CompiledRule = {
    id: text(raw.id, `${where}.id`, problems),
    pack: pack ?? text(raw.pack, `${where}.pack`, problems),
    kind: ruleKind,
    pattern,
    prompt: prompted ? (typeof raw.prompt === 'string' ? raw.prompt : pattern) : null,
    settings: textList(raw.settings, `${where}.settings`, problems, true),
    reason: text(raw.reason, `${where}.reason`, problems),
  };
  if (ruleKind === 'block' && (raw.prompt !== undefined || raw.prompted !== undefined)) {
    problems.push(`${where}: prompt and prompted are for ask rules only`);
  }
  compiledRule(rule, where, problems);
  return rule;
}

function parsePacks(raw: unknown, problems: Problems): Record<string, string> {
  const packs: Record<string, string> = {};
  if (!isRecord(raw)) {
    problems.push('packs must be a table of [packs.<name>] sections');
    return packs;
  }
  for (const [name, value] of Object.entries(raw)) {
    const description = isRecord(value) ? value.description : undefined;
    packs[name] = text(description, `packs.${name}.description`, problems);
  }
  if (!('core' in packs)) problems.push('packs must include core');
  return packs;
}

function parseRules(raw: unknown, packs: Record<string, string>, problems: Problems) {
  const rules: CompiledRule[] = [];
  if (!Array.isArray(raw)) {
    problems.push('rules must be a list of [[rules]] tables');
    return rules;
  }
  const seen = new Set<string>();
  raw.forEach((entry, index) => {
    const rule = parseRule(entry, `rules[${index}]`, problems);
    if (!rule) return;
    if (seen.has(rule.id)) problems.push(`rules[${index}]: duplicate id "${rule.id}"`);
    seen.add(rule.id);
    if (rule.pack && !(rule.pack in packs)) {
      problems.push(`rules[${index}] (${rule.id}): unknown pack "${rule.pack}"`);
    }
    rules.push(rule);
  });
  return rules;
}

/** Validates the parsed TOML document. Throws `ConfigError` listing every problem. */
export function parseFrameworkPolicy(doc: unknown, file = FRAMEWORK_POLICY): FrameworkPolicy {
  const problems: Problems = [];
  const root = isRecord(doc) ? doc : {};
  if (root.format !== FRAMEWORK_FORMAT) problems.push(`format must be ${FRAMEWORK_FORMAT}`);
  const packs = parsePacks(root.packs, problems);
  const defaultPacks = textList(root.default_packs, 'default_packs', problems);
  for (const name of defaultPacks) {
    if (!(name in packs)) problems.push(`default_packs: unknown pack "${name}"`);
  }
  const policy: FrameworkPolicy = {
    defaultPacks,
    packs,
    where: textList(root.where, 'where', problems),
    undo: text(root.undo, 'undo', problems),
    deny: textList(root.deny, 'deny', problems),
    rules: parseRules(root.rules, packs, problems),
  };
  regex(policy.undo, 'undo', problems);
  permissions(policy.deny, 'deny', problems);
  if (problems.length > 0) throw new ConfigError(file, problems);
  return policy;
}

let cached: FrameworkPolicy | undefined;

/** Reads and validates the framework policy file (cached for the life of the process). */
export function loadFrameworkPolicy(): FrameworkPolicy {
  if (cached) return cached;
  let doc: unknown;
  try {
    doc = parse(readFileSync(FRAMEWORK_POLICY, 'utf8'));
  } catch (error) {
    throw new ConfigError(FRAMEWORK_POLICY, [(error as Error).message]);
  }
  cached = parseFrameworkPolicy(doc);
  return cached;
}
