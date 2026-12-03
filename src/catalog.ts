/**
 * The role catalog: every role the framework ships (framework/roles/<id>/role.toml plus its
 * brief.md), and the resolved team roster built from it and a team's config.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readToml } from './config/load.ts';
import { Reader } from './config/merge.ts';
import type { TeamConfig } from './config/types.ts';
import { ConfigError } from './errors.ts';
import { FRAMEWORK_DIR } from './paths.ts';

export const AREA_RULES = ['app-code', 'utility-code', 'tests', 'docs', 'infra'] as const;

export interface RoleDefinition {
  id: string;
  title: string;
  summary: string;
  tier: string;
  suggested: boolean;
  required: boolean;
  /** A team feature the role needs, e.g. "hub". */
  needs?: string;
  rules: string[];
  mcp: string[];
  fallback?: string;
  brief: string;
}

/** A role as it runs on a given team. */
export interface TeamRole extends RoleDefinition {
  session: string;
  model: string;
  effort: string;
}

let cached: Map<string, RoleDefinition> | undefined;

/** Every role in the catalog, by id, in a stable (alphabetical) order. */
export function catalog(): Map<string, RoleDefinition> {
  if (cached) return cached;
  const dir = join(FRAMEWORK_DIR, 'roles');
  const roles = new Map<string, RoleDefinition>();
  for (const id of readdirSync(dir).sort()) {
    const file = join(dir, id, 'role.toml');
    if (!existsSync(file)) continue;
    const raw = readToml(file);
    const reader = new Reader();
    const role: RoleDefinition = {
      id,
      title: reader.string(raw, 'title', id),
      summary: reader.string(raw, 'summary', id),
      tier: reader.string(raw, 'tier', id),
      suggested: reader.boolean(raw, 'suggested', id, false),
      required: reader.boolean(raw, 'required', id, false),
      rules: reader.strings(raw, 'rules', id),
      mcp: reader.strings(raw, 'mcp', id),
      brief: readFileSync(join(dir, id, 'brief.md'), 'utf8'),
    };
    const needs = reader.optionalString(raw, 'needs', id);
    const fallback = reader.optionalString(raw, 'fallback', id);
    if (needs !== undefined) role.needs = needs;
    if (fallback !== undefined) role.fallback = fallback;
    if (reader.problems.length > 0) throw new ConfigError(file, reader.problems);
    roles.set(id, role);
  }
  cached = roles;
  return roles;
}

/** Resolves the team's roster: enabled roles with their session names and models. */
export function teamRoles(config: TeamConfig): TeamRole[] {
  const all = catalog();
  const problems: string[] = [];
  const enabled = new Set(config.roles.enabled);
  for (const role of all.values()) if (role.required) enabled.add(role.id);
  const result: TeamRole[] = [];
  for (const id of enabled) {
    const role = all.get(id);
    if (!role) {
      problems.push(`roles.enabled: no role "${id}" (roles: ${[...all.keys()].join(', ')})`);
      continue;
    }
    if (role.needs === 'hub' && !config.hub.enabled)
      problems.push(`roles.enabled: "${id}" needs [hub] enabled = true`);
    const override = config.roles.overrides[id] ?? {};
    const tierName = override.tier ?? role.tier;
    const tier = config.tiers[tierName];
    if (!tier)
      problems.push(
        `roles.${id}: no tier "${tierName}" (tiers: ${Object.keys(config.tiers).join(', ')})`,
      );
    const title = override.title ?? role.title;
    const rules = override.rules ?? role.rules;
    for (const rule of rules) {
      if (!(AREA_RULES as readonly string[]).includes(rule))
        problems.push(`roles.${id}: no area rule "${rule}"`);
    }
    const mcp = override.mcp ?? role.mcp;
    for (const server of mcp)
      if (!config.mcp[server]) problems.push(`roles.${id}: no MCP server "${server}" in [mcp]`);
    result.push({
      ...role,
      title,
      rules,
      mcp,
      session: `${config.team.prefix} ${title}`,
      model: override.model ?? tier?.model ?? 'sonnet',
      effort: override.effort ?? tier?.effort ?? 'medium',
    });
  }
  for (const id of Object.keys(config.roles.overrides)) {
    if (!all.has(id)) problems.push(`roles.${id}: no such role in the catalog`);
  }
  for (const [person, profile] of Object.entries(config.people)) {
    for (const id of profile.roles)
      if (!enabled.has(id)) problems.push(`people.${person}: "${id}" is not an enabled role`);
  }
  if (problems.length > 0) throw new ConfigError('team.toml', problems);
  const order = [...all.keys()];
  return result.sort((a, b) => rank(a, order) - rank(b, order));
}

/** The Strategist first, then catalog order. */
function rank(role: RoleDefinition, order: string[]): number {
  return role.id === 'strategist' ? -1 : order.indexOf(role.id);
}

/** The session name a reference to `id` resolves to: itself, its fallback chain, or the Strategist. */
export function resolveRoleName(id: string, roles: TeamRole[]): string {
  const all = catalog();
  if (!all.has(id)) throw new Error(`unknown role reference "${id}"`);
  const seen = new Set<string>();
  let current: string | undefined = id;
  while (current && !seen.has(current)) {
    seen.add(current);
    const found = roles.find((role) => role.id === current);
    if (found) return found.session;
    current = all.get(current)?.fallback;
  }
  const strategist = roles.find((role) => role.id === 'strategist');
  if (!strategist) throw new Error('invariant: the strategist is always on the team');
  return strategist.session;
}
