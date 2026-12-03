/**
 * Small checks shared by the guard's three loaders (the framework TOML, a team's `[guard]`
 * section and the compiled JSON). Each records a problem instead of throwing, so one
 * error report lists everything that is wrong, not just the first thing.
 */
import type { CompiledRule, RuleKind } from './types.ts';

export type Problems = string[];

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A non-empty string, or records a problem and returns ''. */
export function text(value: unknown, where: string, problems: Problems): string {
  if (typeof value === 'string' && value.trim() !== '') return value;
  problems.push(`${where} must be a non-empty string`);
  return '';
}

/** A list of non-empty strings (`undefined` allowed when `optional`), or records a problem. */
export function textList(
  value: unknown,
  where: string,
  problems: Problems,
  optional = false,
): string[] {
  if (value === undefined && optional) return [];
  if (Array.isArray(value) && value.every((v) => typeof v === 'string' && v.trim() !== '')) {
    return value as string[];
  }
  problems.push(`${where} must be a list of non-empty strings`);
  return [];
}

/** Records a problem when `source` is not a valid JavaScript regular expression. */
export function regex(source: string, where: string, problems: Problems): void {
  if (source === '') return;
  try {
    new RegExp(source, 'i');
  } catch (error) {
    problems.push(`${where} is not a valid regular expression: ${(error as Error).message}`);
  }
}

export function kind(value: unknown, where: string, problems: Problems): RuleKind {
  if (value === 'ask' || value === 'block') return value;
  problems.push(`${where} must be "ask" or "block"`);
  return 'block';
}

const PERMISSION = /^[A-Za-z][A-Za-z0-9_]*\(.+\)$/;

/** Checks a rule's settings patterns look like Claude Code permission rules, `Tool(...)`. */
export function permissions(list: string[], where: string, problems: Problems): void {
  for (const entry of list) {
    if (!PERMISSION.test(entry)) problems.push(`${where}: "${entry}" is not like Bash(...)`);
  }
}

/**
 * Checks what every rule needs once compiled: valid expressions, and a settings pattern
 * for each prompted ask rule. Without one, auto mode could approve the hook's "ask" by
 * itself and the command would run with nobody asked.
 */
export function compiledRule(rule: CompiledRule, where: string, problems: Problems): void {
  regex(rule.pattern, `${where}.pattern`, problems);
  if (rule.prompt !== null) regex(rule.prompt, `${where}.prompt`, problems);
  permissions(rule.settings, `${where}.settings`, problems);
  if (rule.kind === 'block' && rule.prompt !== null) {
    problems.push(`${where}: only ask rules can have a prompt`);
  }
  if (rule.kind === 'ask' && rule.prompt !== null && rule.settings.length === 0) {
    problems.push(
      `${where}: a prompted ask rule needs at least one settings pattern, or auto mode won't prompt`,
    );
  }
}
