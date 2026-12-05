/**
 * Builds the template context for a team: the values the catalog's `{{…}}` tags can use and
 * the conditions its `{{#if …}}` blocks can test. Keeping every name in one place means a
 * typo in the catalog fails loudly here instead of reaching an agent.
 */
import { join, relative } from 'node:path';
import { resolveRoleName, type TeamRole } from '../catalog.ts';
import type { TeamConfig } from '../config/types.ts';
import { ROLES_DIR } from '../paths.ts';
import type { TemplateContext } from '../template.ts';

const FRONTEND_NAMES: Record<TeamConfig['launch']['frontend'], string> = {
  cli: 'the Claude Code CLI',
  desktop: 'the Claude desktop app',
  'vscode-windows': 'VS Code, a window per role',
  'vscode-tabs': 'VS Code, a tab per role',
};

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A short list of the ask-rule areas, for the safety rules' summary line. */
function askSummary(config: TeamConfig, packs: string[]): string {
  const names: Record<string, string> = {
    git: 'rewriting or deleting git history and branches',
    sql: 'SQL that removes or rewrites data',
    rails: 'database resets',
    terraform: 'infrastructure applies and destroys',
    aws: 'cloud calls that change something',
    kubernetes: 'cluster changes',
    stripe: 'payment changes',
    email: 'sending email',
  };
  const parts = packs.filter((pack) => names[pack]).map((pack) => names[pack]);
  if ((config.guard.rules ?? []).some((rule) => rule.kind === 'ask'))
    parts.push("the team's own additions");
  return parts.length > 0 ? ` ${parts.join(', ')}` : ' anything the team adds to its guard';
}

export interface ContextOptions {
  /** Absolute path the generated file will live at: relative paths are computed from here. */
  fileDir: string;
  /** Guard packs in force (from the compiled policy). */
  packs: string[];
  /** Words the guard accepts as "where" in descriptions. */
  where: string[];
}

export function templateContext(
  config: TeamConfig,
  roles: TeamRole[],
  options: ContextOptions,
): TemplateContext {
  const enabled = new Set(roles.map((role) => role.id));
  const hubPath = join(config.root, config.hub.dir);
  const values: Record<string, unknown> = {
    team: { name: config.team.name, prefix: config.team.prefix },
    owner: config.team.owner,
    'owner.cap': capitalize(config.team.owner),
    subagents: config.subagents,
    conventions: config.conventions,
    agents: config.agents,
    hub: {
      dir: relative(options.fileDir, hubPath) || '.',
      wiki_path: join(hubPath, 'wiki'),
      agent_wiki_version: config.hub.agent_wiki_version,
    },
    board: { stages: config.board.stages, done_stage: config.board.done_stage },
    infra: config.infra,
    launch: {
      frontend: config.launch.frontend,
      frontend_name: FRONTEND_NAMES[config.launch.frontend],
    },
    guard: {
      ask_summary: askSummary(config, options.packs),
      where_examples: options.where.slice(0, 6).join(', '),
    },
    paths: { roles: join(config.root, ROLES_DIR) },
  };
  const flags: Record<string, boolean> = {
    hub: config.hub.enabled,
    board: config.board.enabled,
    board_aws: config.board.enabled && config.board.hosting === 'aws',
    people: Object.keys(config.people).length > 0,
    'conventions.commit_prefix': config.conventions.commit_prefix !== '',
    'infra.terragrunt': config.infra.tool === 'terragrunt',
    'infra.profile': config.infra.profile !== '',
    'infra.region': config.infra.region !== '',
  };
  return {
    values,
    roleName: (id) => resolveRoleName(id, roles),
    condition(name) {
      if (name.startsWith('role.')) {
        const id = name.slice(5);
        resolveRoleName(id, roles); // throws on an unknown role id
        return enabled.has(id);
      }
      if (name in flags) return flags[name] === true;
      throw new Error(`unknown condition "${name}"`);
    },
  };
}
