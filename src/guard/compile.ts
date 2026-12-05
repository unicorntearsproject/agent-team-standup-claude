/**
 * Compiles the framework guard policy plus a team's `[guard]` section into one plain-JSON
 * policy, and derives the generated settings permission lists from it. Because the hook
 * and the settings `ask` list come from the same compiled rules, they can't drift.
 */
import { ConfigError } from '../errors.ts';
import { checkRoots } from './delete-roots.ts';
import { type FrameworkPolicy, loadFrameworkPolicy, parseRule } from './framework.ts';
import {
  COMPILED_FORMAT,
  type CompiledPolicy,
  type CompiledRule,
  type TeamGuardConfig,
} from './types.ts';
import { isRecord, type Problems, textList } from './validate.ts';

/** Where team problems are reported from. */
const TEAM_SOURCE = 'team.toml [guard]';

function choosePacks(team: Record<string, unknown>, base: FrameworkPolicy, problems: Problems) {
  if (team.packs === undefined) return base.defaultPacks;
  const packs = textList(team.packs, 'packs', problems);
  for (const name of packs) {
    if (!(name in base.packs)) {
      problems.push(`packs: unknown pack "${name}" (known: ${Object.keys(base.packs).join(', ')})`);
    }
  }
  if (Array.isArray(team.packs) && !packs.includes('core')) {
    problems.push('packs: the core pack can\'t be turned off; add "core" to the list');
  }
  return [...new Set(packs)];
}

function teamRules(raw: unknown, base: FrameworkPolicy, problems: Problems): CompiledRule[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    problems.push('rules must be a list of [[guard.rules]] tables');
    return [];
  }
  const taken = new Set(base.rules.map((rule) => rule.id));
  const rules: CompiledRule[] = [];
  raw.forEach((entry, index) => {
    const rule = parseRule(entry, `rules[${index}]`, problems, 'team');
    if (!rule) return;
    if (taken.has(rule.id)) problems.push(`rules[${index}]: the id "${rule.id}" is already used`);
    taken.add(rule.id);
    rules.push(rule);
  });
  return rules;
}

/**
 * Builds the compiled policy for a team. With no `team` (or no `packs`), the framework's
 * default packs are on. A team's `packs` replaces the defaults and must include `core`;
 * its `where` list replaces the default place words; its rules are added after the
 * framework's. Block rules come before ask rules so a command that matches both is blocked.
 * Its `delete_roots` are checked against the home folder and `protect` (the team folder and
 * its projects), which a root may never hold.
 * Throws `ConfigError` listing every problem: unknown packs, invalid expressions, missing
 * fields, duplicate ids, unsafe delete roots.
 */
export function compilePolicy(team?: TeamGuardConfig, protect: string[] = []): CompiledPolicy {
  const base = loadFrameworkPolicy();
  const raw: unknown = team ?? {};
  const problems: Problems = [];
  if (!isRecord(raw)) throw new ConfigError(TEAM_SOURCE, ['[guard] must be a table']);
  const packs = choosePacks(raw, base, problems);
  const where = raw.where === undefined ? base.where : textList(raw.where, 'where', problems);
  if (Array.isArray(raw.where) && raw.where.length === 0) {
    problems.push('where must name at least one place');
  }
  const extra = teamRules(raw.rules, base, problems);
  const deleteRoots = checkRoots(raw.delete_roots, protect, problems);
  if (problems.length > 0) throw new ConfigError(TEAM_SOURCE, problems);
  const active = [...base.rules.filter((rule) => packs.includes(rule.pack)), ...extra];
  return {
    format: COMPILED_FORMAT,
    packs: Object.keys(base.packs).filter((name) => packs.includes(name)),
    where: [...where],
    undo: base.undo,
    deny: [...base.deny],
    delete_roots: deleteRoots,
    rules: [
      ...active.filter((rule) => rule.kind === 'block'),
      ...active.filter((rule) => rule.kind === 'ask'),
    ],
  };
}

/**
 * The generated settings permission lists: every rule's settings patterns as `ask`, and
 * the policy's read denials as `deny`. De-duplicated, in policy order, so regenerating
 * an unchanged team gives byte-identical settings.
 */
export function settingsPermissions(policy: CompiledPolicy): { ask: string[]; deny: string[] } {
  return {
    ask: [...new Set(policy.rules.flatMap((rule) => rule.settings))],
    deny: [...new Set(policy.deny)],
  };
}
