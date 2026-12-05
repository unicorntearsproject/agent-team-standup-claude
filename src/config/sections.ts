/**
 * Reads each section of a merged team table into its typed form. Problems are collected on
 * the reader; this module never throws for bad input.
 */
import { isAbsolute, resolve } from 'node:path';
import { isTable, type Reader, type Table } from './merge.ts';
import {
  FRONTENDS,
  INFRA_TOOLS,
  type McpServer,
  type ModelChoice,
  type Project,
  type RoleOverride,
  type TeamConfig,
  type TeamGuardConfig,
} from './types.ts';

const SLUG = /^[a-z0-9][a-z0-9-]*$/;

function modelTable(reader: Reader, raw: unknown, path: string): Record<string, ModelChoice> {
  const result: Record<string, ModelChoice> = {};
  for (const [name, value] of Object.entries(reader.table(raw, path))) {
    const table = reader.table(value, `${path}.${name}`);
    result[name] = {
      model: reader.string(table, 'model', `${path}.${name}`),
      effort: reader.string(table, 'effort', `${path}.${name}`),
    };
  }
  return result;
}

function projects(reader: Reader, root: string, raw: unknown): Project[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    reader.problems.push('projects must be a list of [[projects]] tables');
    return [];
  }
  return raw.map((item, index) => {
    const path = `projects[${index}]`;
    const table = reader.table(item, path);
    reader.known(table, path, ['name', 'path', 'notes']);
    const relative = reader.string(table, 'path', path);
    const notes = reader.optionalString(table, 'notes', path);
    const project: Project = {
      name: reader.string(table, 'name', path),
      relative,
      path: isAbsolute(relative) ? relative : resolve(root, relative),
    };
    if (notes !== undefined) project.notes = notes;
    return project;
  });
}

function roleOverrides(reader: Reader, raw: Table): Record<string, RoleOverride> {
  const result: Record<string, RoleOverride> = {};
  for (const [id, value] of Object.entries(raw)) {
    if (id === 'enabled') continue;
    const path = `roles.${id}`;
    const table = reader.table(value, path);
    reader.known(table, path, ['title', 'model', 'effort', 'tier', 'rules', 'mcp']);
    const override: RoleOverride = {};
    for (const key of ['title', 'model', 'effort', 'tier'] as const) {
      const text = reader.optionalString(table, key, path);
      if (text !== undefined) override[key] = text;
    }
    if (table.rules !== undefined) override.rules = reader.strings(table, 'rules', path);
    if (table.mcp !== undefined) override.mcp = reader.strings(table, 'mcp', path);
    result[id] = override;
  }
  return result;
}

function mcpServers(reader: Reader, raw: unknown): Record<string, McpServer> {
  const result: Record<string, McpServer> = {};
  for (const [name, value] of Object.entries(reader.table(raw, 'mcp'))) {
    const path = `mcp.${name}`;
    const table = reader.table(value, path);
    const server: McpServer = {
      command: reader.string(table, 'command', path),
      args: reader.strings(table, 'args', path),
    };
    if (isTable(table.env)) server.env = table.env as Record<string, string>;
    result[name] = server;
  }
  return result;
}

function people(reader: Reader, raw: unknown): Record<string, { roles: string[] }> {
  const result: Record<string, { roles: string[] }> = {};
  for (const [name, value] of Object.entries(reader.table(raw, 'people'))) {
    if (!SLUG.test(name))
      reader.problems.push(`people.${name}: names are lowercase letters, digits and hyphens`);
    result[name] = {
      roles: reader.strings(reader.table(value, `people.${name}`), 'roles', `people.${name}`),
    };
  }
  return result;
}

function hub(reader: Reader, raw: Table): TeamConfig['hub'] {
  const result: TeamConfig['hub'] = {
    enabled: reader.boolean(raw, 'enabled', 'hub', false),
    dir: reader.string(raw, 'dir', 'hub'),
    branch: reader.string(raw, 'branch', 'hub'),
    remote: reader.string(raw, 'remote', 'hub'),
    agent_wiki_version: reader.string(raw, 'agent_wiki_version', 'hub'),
  };
  const repo = reader.optionalString(raw, 'repo', 'hub');
  if (repo !== undefined) result.repo = repo;
  return result;
}

function board(reader: Reader, raw: Table): TeamConfig['board'] {
  const result: TeamConfig['board'] = {
    enabled: reader.boolean(raw, 'enabled', 'board', false),
    hosting: reader.oneOf(raw, 'hosting', 'board', ['wiki', 'aws'] as const, 'wiki'),
    stages: reader.strings(raw, 'stages', 'board'),
    done_stage: reader.string(raw, 'done_stage', 'board'),
  };
  if (!result.stages.includes(result.done_stage)) {
    reader.problems.push(`board.done_stage "${result.done_stage}" must be one of board.stages`);
  }
  if (raw.aws !== undefined) {
    const aws = reader.table(raw.aws, 'board.aws');
    result.aws = {
      profile: reader.string(aws, 'profile', 'board.aws'),
      region: reader.string(aws, 'region', 'board.aws'),
      // The bucket exists only after the board module is deployed, so until hosting is
      // switched to "aws" it may be empty (ats init writes it that way).
      bucket:
        result.hosting === 'aws'
          ? reader.string(aws, 'bucket', 'board.aws')
          : (reader.optionalString(aws, 'bucket', 'board.aws') ?? ''),
      prefix: reader.string(aws, 'prefix', 'board.aws', 'in-flight'),
    };
    const distribution = reader.optionalString(aws, 'distribution', 'board.aws');
    const url = reader.optionalString(aws, 'url', 'board.aws');
    if (distribution !== undefined) result.aws.distribution = distribution;
    if (url !== undefined) result.aws.url = url;
  }
  if (result.hosting === 'aws' && !result.aws)
    reader.problems.push('board.hosting = "aws" needs a [board.aws] table');
  return result;
}

/** Lowercase words joined by hyphens: the default name prefix and Project tag. */
function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function infra(reader: Reader, raw: Table, name: string, prefix: string): TeamConfig['infra'] {
  reader.known(raw, 'infra', ['tool', 'profile', 'region', 'name_prefix', 'project_tag']);
  return {
    tool: reader.oneOf(raw, 'tool', 'infra', INFRA_TOOLS, 'terragrunt'),
    profile: reader.optionalString(raw, 'profile', 'infra') ?? '',
    region: reader.optionalString(raw, 'region', 'infra') ?? '',
    name_prefix: reader.optionalString(raw, 'name_prefix', 'infra') || `${slug(prefix)}-`,
    project_tag: reader.optionalString(raw, 'project_tag', 'infra') || slug(name),
  };
}

/** Reads every section of the merged table into a TeamConfig. */
export function readSections(reader: Reader, root: string, merged: Table): TeamConfig {
  const team = reader.table(merged.team, 'team');
  const prefix = reader.string(team, 'prefix', 'team');
  if (prefix && !/^[A-Za-z0-9][A-Za-z0-9 _-]{0,15}$/.test(prefix)) {
    reader.problems.push(
      'team.prefix must be 1-16 letters, digits, spaces, hyphens or underscores',
    );
  }
  const roles = reader.table(merged.roles, 'roles');
  const conventions = reader.table(merged.conventions, 'conventions');
  const launch = reader.table(merged.launch, 'launch');
  reader.known(team, 'team', ['name', 'prefix', 'owner']);
  reader.known(conventions, 'conventions', [
    'dev_branch',
    'environments',
    'production',
    'bug_log',
    'bug_prefix',
    'docs_root',
    'commit_prefix',
  ]);
  reader.known(launch, 'launch', ['frontend']);
  reader.known(reader.table(merged.hub, 'hub'), 'hub', [
    'enabled',
    'dir',
    'repo',
    'branch',
    'remote',
    'agent_wiki_version',
  ]);
  reader.known(reader.table(merged.board, 'board'), 'board', [
    'enabled',
    'hosting',
    'stages',
    'done_stage',
    'aws',
  ]);
  reader.known(reader.table(merged.guard, 'guard'), 'guard', [
    'packs',
    'where',
    'rules',
    'delete_roots',
  ]);
  return {
    root,
    team: {
      name: reader.string(team, 'name', 'team'),
      prefix,
      owner: reader.string(team, 'owner', 'team'),
    },
    projects: projects(reader, root, merged.projects),
    roles: {
      enabled: reader.strings(roles, 'enabled', 'roles', ['strategist']),
      overrides: roleOverrides(reader, roles),
    },
    tiers: modelTable(reader, merged.tiers, 'tiers'),
    agents: modelTable(reader, merged.agents, 'agents'),
    subagents: {
      max: reader.integer(reader.table(merged.subagents, 'subagents'), 'max', 'subagents', 2),
    },
    conventions: {
      dev_branch: reader.string(conventions, 'dev_branch', 'conventions'),
      environments: reader.strings(conventions, 'environments', 'conventions'),
      production: reader.string(conventions, 'production', 'conventions'),
      bug_log: reader.string(conventions, 'bug_log', 'conventions'),
      bug_prefix: reader.string(conventions, 'bug_prefix', 'conventions'),
      docs_root: reader.string(conventions, 'docs_root', 'conventions'),
      commit_prefix: reader.optionalString(conventions, 'commit_prefix', 'conventions') ?? '',
    },
    launch: { frontend: reader.oneOf(launch, 'frontend', 'launch', FRONTENDS, 'cli') },
    hub: hub(reader, reader.table(merged.hub, 'hub')),
    board: board(reader, reader.table(merged.board, 'board')),
    infra: infra(
      reader,
      reader.table(merged.infra, 'infra'),
      reader.optionalString(team, 'name', 'team') ?? '',
      prefix,
    ),
    guard: reader.table(merged.guard, 'guard') as TeamGuardConfig,
    people: people(reader, merged.people),
    mcp: mcpServers(reader, merged.mcp),
  };
}
