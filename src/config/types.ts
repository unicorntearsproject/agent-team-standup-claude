/**
 * The shape of a loaded team: `team.toml` merged over `framework/defaults.toml`, validated,
 * with paths made absolute. Everything the generator and the commands need comes from here.
 */

export type { TeamGuardConfig } from '../guard/types.ts';

import type { TeamGuardConfig } from '../guard/types.ts';

export const FRONTENDS = ['cli', 'desktop', 'vscode-windows', 'vscode-tabs'] as const;
export type Frontend = (typeof FRONTENDS)[number];

export interface ModelChoice {
  model: string;
  effort: string;
}

export interface Project {
  name: string;
  /** Absolute path. */
  path: string;
  /** Path as written in team.toml, relative to the team root. */
  relative: string;
  /** Team-relative path of the project's notes file, if any. */
  notes?: string;
}

export interface RoleOverride {
  title?: string;
  model?: string;
  effort?: string;
  tier?: string;
  rules?: string[];
  mcp?: string[];
}

export interface McpServer {
  command: string;
  args: string[];
  env?: Record<string, string>;
}

export interface BoardAws {
  profile: string;
  region: string;
  bucket: string;
  prefix: string;
  distribution?: string;
  url?: string;
}

export const INFRA_TOOLS = ['terragrunt', 'terraform'] as const;

/** How the team manages infrastructure; read by the infra rules and the Infra role. */
export interface InfraConfig {
  /** The infrastructure-as-code tool every plan and apply runs through. */
  tool: (typeof INFRA_TOOLS)[number];
  /** Cloud CLI profile passed explicitly on every raw call; empty if the team sets none. */
  profile: string;
  /** Region passed explicitly on every raw call; empty if the team sets none. */
  region: string;
  /** Resources are the team's only with this name prefix and this `Project` tag. */
  name_prefix: string;
  project_tag: string;
}

export interface TeamConfig {
  /** Absolute path of the folder holding team.toml. */
  root: string;
  team: { name: string; prefix: string; owner: string };
  projects: Project[];
  roles: { enabled: string[]; overrides: Record<string, RoleOverride> };
  tiers: Record<string, ModelChoice>;
  agents: Record<string, ModelChoice>;
  subagents: { max: number };
  conventions: {
    dev_branch: string;
    environments: string[];
    production: string;
    bug_log: string;
    bug_prefix: string;
    docs_root: string;
    commit_prefix: string;
  };
  launch: { frontend: Frontend };
  hub: {
    enabled: boolean;
    dir: string;
    repo?: string;
    branch: string;
    remote: string;
    agent_wiki_version: string;
  };
  board: {
    enabled: boolean;
    hosting: 'wiki' | 'aws';
    stages: string[];
    done_stage: string;
    aws?: BoardAws;
  };
  infra: InfraConfig;
  guard: TeamGuardConfig;
  people: Record<string, { roles: string[] }>;
  mcp: Record<string, McpServer>;
}
