/**
 * `ats hook <event> --team DIR [options]`: the team's Claude Code hooks.
 *
 * - `session-start --role <id>`: names the session for its role; syncs the hub.
 * - `session-start --tabs`: the VS Code tab layout; gives a claimed tab its name back.
 * - `prompt`: the tab layout's `/role <id>` claim.
 * - `ask`: the tab layout's question-tool gate; exits 2 for any role but the Strategist.
 * - `post-tool`: syncs the hub after a command that made a git commit.
 *
 * A hook must never break a session: any unexpected error is logged as a warning and the
 * hook exits 0 with no output. The deliberate exceptions exit 2 so the agent sees the
 * message: a failed hub sync after a commit, and a refused question.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { loadTeam } from '../config/load.ts';
import type { TeamConfig } from '../config/types.ts';
import { syncTeamHub } from '../hub/team-sync.ts';
import { log, out } from '../log.ts';
import {
  type HookInput,
  madeCommit,
  roleSessionStart,
  tabAsk,
  tabPrompt,
  tabSessionStart,
} from './events.ts';

function readInput(): HookInput {
  try {
    const text = readFileSync(0, 'utf8');
    return text.trim() ? (JSON.parse(text) as HookInput) : {};
  } catch (error) {
    log.warn(`hook: unreadable input (${error instanceof Error ? error.message : String(error)})`);
    return {};
  }
}

/** Syncs the hub if it is on and checked out; returns a one-line note for the agent. */
function hubNote(config: TeamConfig): { ok: boolean; note?: string } {
  if (!config.hub.enabled || !existsSync(join(config.root, config.hub.dir, '.git')))
    return { ok: true };
  const result = syncTeamHub(config);
  if (result.code === 0) return { ok: true, note: `Hub: ${result.message}` };
  const strategist = `${config.team.prefix} Strategist`;
  return {
    ok: false,
    note: `Hub sync failed (exit ${result.code}): ${result.message}. Tell ${strategist}; don't retry by hand more than once.`,
  };
}

function emit(value: unknown): void {
  if (value !== undefined) out(JSON.stringify(value));
}

async function handle(
  event: string,
  values: Record<string, string | boolean | undefined>,
): Promise<number> {
  const config = loadTeam(String(values.team));
  const input = readInput();
  if (event === 'session-start') {
    const note = hubNote(config).note;
    emit(
      values.tabs
        ? tabSessionStart(config, input, note)
        : roleSessionStart(config, String(values.role), note),
    );
    return 0;
  }
  if (event === 'prompt') {
    emit(tabPrompt(config, input));
    return 0;
  }
  if (event === 'ask') {
    const refusal = tabAsk(config, input);
    if (!refusal) return 0;
    process.stderr.write(`${refusal}\n`);
    return 2;
  }
  if (event === 'post-tool') {
    if (!madeCommit(input.tool_input?.command ?? '')) return 0;
    const { ok, note } = hubNote(config);
    if (ok) return 0;
    process.stderr.write(`${note}\n`);
    return 2;
  }
  log.warn(`hook: unknown event "${event}"`);
  return 0;
}

export async function run(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    strict: false,
    options: { team: { type: 'string' }, role: { type: 'string' }, tabs: { type: 'boolean' } },
  });
  const event = positionals[0] ?? '';
  if (typeof values.team !== 'string') {
    log.warn('hook: --team is missing; run ats prepare');
    return 0;
  }
  try {
    return await handle(event, values);
  } catch (error) {
    log.warn(`hook ${event}: ${error instanceof Error ? error.message : String(error)}`);
    return 0;
  }
}
