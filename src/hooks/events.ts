/**
 * The team's session hooks, as pure functions from the hook's input to its output, so they
 * can be tested without Claude Code. `command.ts` does the process I/O.
 *
 * Output contract (https://code.claude.com/docs/en/hooks.md, checked 2026-12-02):
 * SessionStart and UserPromptSubmit may return `hookSpecificOutput.sessionTitle` (same effect
 * as `/rename`) and `additionalContext` (added to the conversation).
 */
import { isAbsolute, relative } from 'node:path';
import { type TeamRole, teamRoles } from '../catalog.ts';
import type { TeamConfig } from '../config/types.ts';
import { ASKING_ROLE } from '../generate/settings.ts';
import { expandedBrief } from './brief.ts';
import { lookupClaim, recordClaim } from './registry.ts';

export interface HookInput {
  session_id?: string;
  hook_event_name?: string;
  source?: string;
  prompt?: string;
  cwd?: string;
  tool_input?: { command?: string };
}

/** The session's folder relative to the team root, if it is the root or inside it. */
function folderOf(root: string, cwd: string | undefined): string | undefined {
  if (!cwd) return undefined;
  const path = relative(root, cwd).replaceAll('\\', '/');
  if (path.startsWith('..') || isAbsolute(path)) return undefined;
  return path === '' ? '.' : path;
}

export interface HookOutput {
  hookSpecificOutput?: {
    hookEventName: string;
    sessionTitle?: string;
    additionalContext?: string;
  };
}

function find(roles: TeamRole[], id: string): TeamRole | undefined {
  return roles.find((role) => role.id === id);
}

function output(event: string, title?: string, context?: string): HookOutput {
  return {
    hookSpecificOutput: {
      hookEventName: event,
      ...(title ? { sessionTitle: title } : {}),
      ...(context ? { additionalContext: context } : {}),
    },
  };
}

/** SessionStart in a role folder: the session always carries its role's name. */
export function roleSessionStart(config: TeamConfig, roleId: string, extra?: string): HookOutput {
  const role = find(teamRoles(config), roleId);
  return output('SessionStart', role?.session, extra);
}

/**
 * SessionStart in the tab layout: a tab that claimed a role gets its name back; after a
 * clear or compact it also gets its brief again, since the conversation lost it.
 */
export function tabSessionStart(config: TeamConfig, input: HookInput, extra?: string): HookOutput {
  const claim = input.session_id ? lookupClaim(config.root, input.session_id) : undefined;
  const role = claim ? find(teamRoles(config), claim.role) : undefined;
  if (!role) {
    const hint = 'This tab has no team role yet. To take one, type `/role <name>` (see TEAM.md).';
    return output('SessionStart', undefined, [extra, hint].filter(Boolean).join('\n'));
  }
  const reload = input.source === 'clear' || input.source === 'compact';
  const brief = reload ? expandedBrief(config.root, role.id) : undefined;
  return output(
    'SessionStart',
    role.session,
    [extra, brief].filter(Boolean).join('\n\n') || undefined,
  );
}

const CLAIM = /^\s*\/role\s+([a-z0-9-]+)\s*$|<!-- ats-role: ([a-z0-9-]+) -->/m;

/** UserPromptSubmit in the tab layout: `/role <id>` claims a role for this tab. */
export function tabPrompt(config: TeamConfig, input: HookInput): HookOutput | undefined {
  const match = CLAIM.exec(input.prompt ?? '');
  if (!match) return undefined;
  const id = match[1] ?? match[2] ?? '';
  const roles = teamRoles(config);
  const role = find(roles, id);
  if (!role) {
    const names = roles.map((r) => r.id).join(', ');
    return output(
      'UserPromptSubmit',
      undefined,
      `There is no "${id}" role on this team. Roles: ${names}.`,
    );
  }
  if (input.session_id)
    recordClaim(config.root, input.session_id, role.id, folderOf(config.root, input.cwd));
  const brief =
    expandedBrief(config.root, role.id) ?? `Run \`ats prepare ${role.id}\`, then try again.`;
  return output(
    'UserPromptSubmit',
    role.session,
    `You are ${role.session}. Your role brief:\n\n${brief}`,
  );
}

/**
 * PreToolUse on the question tool in the tab layout: the refusal message for a tab that
 * claimed a role other than the Strategist, or undefined to allow. A tab with no role yet is
 * the owner's own session, so it may ask.
 */
export function tabAsk(config: TeamConfig, input: HookInput): string | undefined {
  const claim = input.session_id ? lookupClaim(config.root, input.session_id) : undefined;
  if (!claim || claim.role === ASKING_ROLE) return undefined;
  const strategist = find(teamRoles(config), ASKING_ROLE)?.session ?? 'the Strategist';
  return `Only ${strategist} asks the owner questions. Send yours to ${strategist} with SendMessage: first line tagged [QUESTION] or [REQUEST], with your recommendation. Then carry on with independent work, or stop and wait for the reply.`;
}

const COMMIT = /(^|[^a-z])git(\s+-[a-z]+(\s+[^\s-]\S*)?)*\s+commit(\s|$)/i;

/** Whether a shell command made a git commit (the trigger for a hub sync after a tool call). */
export function madeCommit(command: string): boolean {
  return COMMIT.test(command);
}
