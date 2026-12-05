/**
 * Builds the `.claude/settings.json` files `ats prepare` writes.
 *
 * - A role folder's settings carry the role's model and effort, the guard hook, the
 *   generated permission lists, the team's projects as extra directories, and the session
 *   hooks (naming and hub sync).
 * - The roles root (`roles/.claude/settings.json`) serves the VS Code "tab per role" layout:
 *   the same guard and permissions, plus the `/role` hooks, but no model, since every tab
 *   shares it.
 * - Only the Strategist may use the question tool (AskUserQuestion). Role folders deny it
 *   outright; the shared tab settings refuse it through `ats hook ask` for any tab that
 *   claimed another role.
 *
 * Hook commands call the framework's built CLI with absolute, double-quoted paths.
 * Settings keys verified against https://code.claude.com/docs/en/settings-reference.md
 * (2026-12-02).
 */
import { join } from 'node:path';
import type { TeamRole } from '../catalog.ts';
import type { TeamConfig } from '../config/types.ts';
import { CLI_ENTRY, STATE_DIR } from '../paths.ts';

/** The one role that may prompt the owner with the question tool; the rest go through it. */
export const ASKING_ROLE = 'strategist';
const QUESTION_TOOL = 'AskUserQuestion';

export interface Permissions {
  ask: string[];
  deny: string[];
}

function quote(path: string): string {
  if (/["\n]/.test(path))
    throw new Error(`paths with quotes or line breaks are not supported: ${path}`);
  return `"${path}"`;
}

/** The shell command a hook runs: `node "<cli>" <args…> --team "<root>"`. */
export function hookCommand(config: TeamConfig, ...args: string[]): string {
  return cliCommand(...args, '--team', quote(config.root));
}

/** `node "<cli>" <args…>`, for hooks that take no `--team`, such as the guard. */
function cliCommand(...args: string[]): string {
  return ['node', quote(CLI_ENTRY), ...args].join(' ');
}

function command(text: string, timeout: number) {
  return { type: 'command', command: text, timeout };
}

function baseSettings(config: TeamConfig, permissions: Permissions): Record<string, unknown> {
  const directories = config.projects.map((project) => project.path);
  if (config.hub.enabled) directories.push(join(config.root, config.hub.dir));
  return {
    permissions: {
      defaultMode: 'auto',
      ask: permissions.ask,
      deny: permissions.deny,
      ...(directories.length > 0 ? { additionalDirectories: directories } : {}),
    },
    env: { CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD: '1' },
    crossSessionInbound: 'accept',
  };
}

/** The guard reads only its compiled policy and rejects any other argument (fail closed). */
function guardHook(config: TeamConfig) {
  const policy = join(config.root, STATE_DIR, 'guard.json');
  return {
    matcher: 'Bash|PowerShell',
    hooks: [command(cliCommand('guard', '--policy', quote(policy)), 10)],
  };
}

/** Settings for one role's folder. */
export function roleSettings(
  config: TeamConfig,
  role: TeamRole,
  permissions: Permissions,
): Record<string, unknown> {
  const hooks: Record<string, unknown[]> = {
    PreToolUse: [guardHook(config)],
    SessionStart: [
      {
        matcher: 'startup|resume|clear|compact',
        hooks: [command(hookCommand(config, 'hook', 'session-start', '--role', role.id), 90)],
      },
    ],
  };
  if (config.hub.enabled) {
    hooks.PostToolUse = [
      {
        matcher: 'Bash|PowerShell',
        hooks: [command(hookCommand(config, 'hook', 'post-tool'), 90)],
      },
    ];
  }
  // A bare tool name in `deny` removes the tool from the session entirely.
  const deny = role.id === ASKING_ROLE ? permissions.deny : [...permissions.deny, QUESTION_TOOL];
  return {
    model: role.model,
    effortLevel: role.effort,
    ...baseSettings(config, { ...permissions, deny }),
    hooks,
  };
}

/** Settings for the roles root, used by the VS Code "tab per role" layout. */
export function rootSettings(
  config: TeamConfig,
  permissions: Permissions,
): Record<string, unknown> {
  const hooks: Record<string, unknown[]> = {
    PreToolUse: [
      guardHook(config),
      // Tabs share these settings, so the question tool is refused per claimed role.
      { matcher: QUESTION_TOOL, hooks: [command(hookCommand(config, 'hook', 'ask'), 10)] },
    ],
    SessionStart: [
      {
        matcher: 'startup|resume|clear|compact',
        hooks: [command(hookCommand(config, 'hook', 'session-start', '--tabs'), 90)],
      },
    ],
    UserPromptSubmit: [{ hooks: [command(hookCommand(config, 'hook', 'prompt'), 30)] }],
  };
  if (config.hub.enabled) {
    hooks.PostToolUse = [
      {
        matcher: 'Bash|PowerShell',
        hooks: [command(hookCommand(config, 'hook', 'post-tool'), 90)],
      },
    ];
  }
  return { ...baseSettings(config, permissions), hooks };
}

/** The `.mcp.json` for one role. */
export function mcpConfig(config: TeamConfig, role: TeamRole, render: (text: string) => string) {
  const names = [
    ...(config.hub.enabled ? ['agent-wiki'] : []),
    ...role.mcp.filter((name) => name !== 'agent-wiki'),
  ];
  const servers: Record<string, unknown> = {};
  for (const name of names) {
    const server = config.mcp[name];
    if (!server) throw new Error(`invariant: MCP server "${name}" was validated`);
    servers[name] = {
      command: server.command,
      args: server.args.map(render),
      ...(server.env ? { env: server.env } : {}),
    };
  }
  return { mcpServers: servers };
}
