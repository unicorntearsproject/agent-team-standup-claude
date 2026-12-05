/**
 * Checks one Bash or PowerShell tool call against a compiled guard policy.
 *
 * Order matters, and follows the original guard:
 * 1. Block rules, then the folder-delete check: these block in every permission mode.
 * 2. Prompted commands (Bash only): the person's approval prompt shows the tool call's
 *    `description`, so it must name a place and say whether the change can be undone; and
 *    the command must run alone, because Claude Code's settings `ask` patterns only match a
 *    command run on its own (`cd x && terraform apply` would run without asking).
 * 3. Ask rules: the hook asks. In the PowerShell tool they block instead, because the
 *    settings `ask` patterns are written for Bash.
 *
 * Matching is case-insensitive, on the whole command text, so `bash -c '...'`, `/bin/rm`
 * and compound commands are caught too.
 */
import { type DeleteContext, deletesFolder } from './folders.ts';
import type { CompiledPolicy, GuardInput, GuardResult } from './types.ts';

function folderDelete(roots: string[]): string {
  const where = roots.length > 0 ? `, or under ${roots.join(', ')} (the team's delete roots),` : '';
  return `deleting folders (only your own temp files under a temp folder${where} may be removed this way)`;
}

/** What the hook knows about its environment, for the folder-delete check. */
export interface GuardEnv {
  tmpdir?: string;
}

/** Anything that chains or substitutes commands: `&&`, `||`, `;`, `|`, a lone `&`, `$(`, backticks. */
const NOT_ALONE = /&&|\|\||;|\||(^|\s)&(\s|$)|\$\(|`/;

const OK: GuardResult = { decision: 'ok', reason: '' };

function block(reason: string): GuardResult {
  return {
    decision: 'block',
    reason: `Blocked by team safety rules: ${reason}. Ask a person to run it themselves if it's really needed.`,
  };
}

function matches(pattern: string, text: string): boolean {
  return new RegExp(pattern, 'i').test(text);
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** True when the description names one of the policy's places, as whole words. */
export function namesPlace(description: string, where: string[]): boolean {
  return where.some((place) => {
    const words = escapeRegex(place.trim()).replace(/\s+/g, '\\s+');
    return new RegExp(`(^|[^a-z0-9])${words}($|[^a-z0-9])`, 'i').test(description);
  });
}

function describeAgain(where: string[]): GuardResult {
  const places = where.slice(0, 5).join(', ');
  return {
    decision: 'block',
    reason:
      'Not run: this command will ask a person for approval, and the prompt shows your description, which must be plain English. ' +
      `Rewrite the description to say what will happen, where (for example: ${places}) and whether it can be undone, then run it again. ` +
      'No IDs or jargon. Example: "Release the login fix to the live site. It can be rolled back."',
  };
}

const RUN_ALONE: GuardResult = {
  decision: 'block',
  reason:
    "Not run: this command needs a person's OK, and the approval prompt only appears when it runs on its own. " +
    "Run it alone: no 'cd ... &&', no ';', '|', '||', '&', '$( )' or backticks. Use absolute paths or git -C instead of cd if needed.",
};

function checkPrompted(command: string, description: string, policy: CompiledPolicy) {
  const prompted = policy.rules.some(
    (rule) => rule.kind === 'ask' && rule.prompt !== null && matches(rule.prompt, command),
  );
  if (!prompted) return undefined;
  if (!namesPlace(description, policy.where) || !matches(policy.undo, description)) {
    return describeAgain(policy.where);
  }
  return NOT_ALONE.test(command) ? RUN_ALONE : undefined;
}

/**
 * Decides what the hook does with one tool call. Calls without a command are ok. The
 * returned reason is the whole message: for `block` it goes to the agent on stderr, for
 * `ask` it is shown to the person in the approval prompt.
 */
export function evaluate(
  input: GuardInput,
  policy: CompiledPolicy,
  env: GuardEnv = {},
): GuardResult {
  const command = input.tool_input?.command;
  if (typeof command !== 'string' || command === '') return OK;
  const tool = typeof input.tool_name === 'string' ? input.tool_name : 'Bash';
  const description = String(input.tool_input?.description ?? '');
  const powershell = tool === 'PowerShell';

  for (const rule of policy.rules) {
    if (rule.kind === 'block' && matches(rule.pattern, command)) return block(rule.reason);
  }
  const roots = policy.delete_roots ?? [];
  const ctx: DeleteContext = { roots };
  if (typeof input.cwd === 'string') ctx.cwd = input.cwd;
  if (env.tmpdir) ctx.tmpdir = env.tmpdir;
  if (deletesFolder(command, ctx)) return block(folderDelete(roots));
  if (!powershell) {
    const sentBack = checkPrompted(command, description, policy);
    if (sentBack) return sentBack;
  }
  const ask = policy.rules.find((rule) => rule.kind === 'ask' && matches(rule.pattern, command));
  if (!ask) return OK;
  if (powershell) {
    return block(
      `${ask.reason}, in the PowerShell tool (use the Bash tool, where it stops for a person's OK)`,
    );
  }
  return {
    decision: 'ask',
    reason: `This needs your OK: ${ask.reason}. Read the description above: it says what happens, where, and whether it can be undone.`,
  };
}

/** What the hook process writes and exits with, per Claude Code's PreToolUse contract. */
export interface HookResponse {
  code: number;
  stdout: string;
  stderr: string;
}

/**
 * Turns a result into the hook protocol: ok exits 0 silently; ask prints the
 * `permissionDecision: "ask"` JSON on stdout and exits 0; block prints the message on
 * stderr and exits 2, which Claude Code shows to the agent and refuses the call.
 */
export function hookResponse(result: GuardResult): HookResponse {
  if (result.decision === 'block') return { code: 2, stdout: '', stderr: `${result.reason}\n` };
  if (result.decision === 'ask') {
    const output = {
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'ask',
        permissionDecisionReason: result.reason,
      },
    };
    return { code: 0, stdout: `${JSON.stringify(output)}\n`, stderr: '' };
  }
  return { code: 0, stdout: '', stderr: '' };
}
