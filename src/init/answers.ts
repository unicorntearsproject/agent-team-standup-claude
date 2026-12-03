/**
 * The answers `ats init` needs, whether they come from the interactive questions or from an
 * answers file (`--answers <file.json>`) written by an agent that asked the person itself.
 * One shape for both, validated in one place.
 */
import { readFileSync } from 'node:fs';
import { catalog } from '../catalog.ts';
import { FRONTENDS, type Frontend } from '../config/types.ts';
import { ConfigError } from '../errors.ts';

export interface Answers {
  name: string;
  prefix: string;
  owner: string;
  projects: { name: string; path: string }[];
  frontend: Frontend;
  hub: { enabled: boolean; repo?: string };
  board: {
    enabled: boolean;
    hosting: 'wiki' | 'aws';
    aws?: { profile: string; region: string };
  };
  roles: string[];
  packs: string[];
  people: Record<string, string[]>;
}

export const OPTIONAL_PACKS = ['kubernetes', 'rails', 'stripe', 'email'];
export const DEFAULT_PACKS = ['core', 'git', 'sql', 'terraform', 'aws', 'kubernetes'];

/** A default session prefix from a team name: its initials, or its first word, uppercased. */
export function defaultPrefix(name: string): string {
  const words = name.split(/[^A-Za-z0-9]+/).filter(Boolean);
  const initials = words.map((word) => word[0]).join('');
  const prefix = (words.length > 1 ? initials : (words[0] ?? 'TEAM')).toUpperCase();
  return prefix.slice(0, 8) || 'TEAM';
}

/** Checks a parsed answers object and fills defaults; throws a ConfigError listing every problem. */
export function checkAnswers(raw: unknown, source = 'answers'): Answers {
  const problems: string[] = [];
  const data = (raw ?? {}) as Record<string, unknown>;
  const text = (key: string, fallback?: string): string => {
    const value = data[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (fallback !== undefined) return fallback;
    problems.push(`${key} is required`);
    return '';
  };
  const name = text('name');
  const known = [...catalog().keys()];
  const roles = Array.isArray(data.roles) ? (data.roles as string[]) : ['strategist'];
  for (const role of roles) if (!known.includes(role)) problems.push(`roles: no role "${role}"`);
  if (!roles.includes('strategist')) roles.unshift('strategist');
  const hub = (data.hub ?? { enabled: false }) as Answers['hub'];
  if (roles.includes('hub') && !hub.enabled) problems.push('roles: "hub" needs hub.enabled = true');
  const board = (data.board ?? { enabled: false, hosting: 'wiki' }) as Answers['board'];
  if (board.hosting === 'aws' && !board.aws)
    problems.push('board.hosting "aws" needs board.aws {profile, region}');
  const frontend = text('frontend', 'cli') as Frontend;
  if (!FRONTENDS.includes(frontend))
    problems.push(`frontend must be one of: ${FRONTENDS.join(', ')}`);
  const projects = Array.isArray(data.projects) ? (data.projects as Answers['projects']) : [];
  for (const [index, project] of projects.entries()) {
    if (!project?.path) problems.push(`projects[${index}].path is required`);
  }
  const packs = Array.isArray(data.packs) ? (data.packs as string[]) : DEFAULT_PACKS;
  if (problems.length > 0) throw new ConfigError(source, problems);
  return {
    name,
    prefix: text('prefix', defaultPrefix(name)),
    owner: text('owner', 'the owner'),
    projects: projects.map((p) => ({
      name: p.name || (p.path.split(/[\\/]/).filter(Boolean).pop() ?? p.path),
      path: p.path,
    })),
    frontend,
    hub,
    board: {
      enabled: Boolean(board.enabled),
      hosting: board.hosting ?? 'wiki',
      ...(board.aws ? { aws: board.aws } : {}),
    },
    roles: [...new Set(roles)],
    packs: packs.includes('core') ? packs : ['core', ...packs],
    people: (data.people ?? {}) as Record<string, string[]>,
  };
}

export function readAnswers(file: string): Answers {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new ConfigError(file, [error instanceof Error ? error.message : String(error)]);
  }
  return checkAnswers(raw, file);
}
