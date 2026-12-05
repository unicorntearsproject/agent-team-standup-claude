/**
 * `ats guard [--policy <compiled.json>]`: the PreToolUse hook on the Bash and PowerShell
 * tools. Claude Code runs it before every shell command, with the tool call as JSON on
 * stdin, so it imports only what it needs.
 *
 * Failure handling is deliberate:
 * - stdin that isn't valid JSON is let through (exit 0, with a warning): a hook that can't
 *   read its input shouldn't brick the session.
 * - a missing or invalid policy file fails closed (exit 2): a broken guard must not
 *   silently stop guarding.
 * Without `--policy` (for trying it out), the framework's default packs are used.
 */
import { UsageError } from '../errors.ts';
import { log, out } from '../log.ts';
import { loadCompiledPolicy } from './compiled.ts';
import { evaluate, type GuardEnv, type HookResponse, hookResponse } from './evaluate.ts';
import type { CompiledPolicy, GuardInput } from './types.ts';

const USAGE = `Usage: ats guard [--policy <compiled-policy.json>]

The guard hook. Reads a Claude Code PreToolUse call as JSON on stdin and exits 0 (ok, or
an "ask" decision as JSON on stdout) or 2 (blocked, message on stderr).`;

/** The `--policy` file, if given. Anything else is an error, so the hook fails closed. */
function policyArg(args: string[]): string | undefined {
  if (args.length === 0) return undefined;
  if (args.length === 2 && args[0] === '--policy' && args[1]) return args[1];
  throw new UsageError(`ats guard: unexpected arguments: ${args.join(' ')}`);
}

function broken(problem: string): HookResponse {
  return {
    code: 2,
    stdout: '',
    stderr:
      `Blocked: the team's guard policy is broken, so no shell command can run safely.\n${problem}\n` +
      'Ask a person to run `ats prepare` to rebuild it.\n',
  };
}

async function policyFor(file: string | undefined): Promise<CompiledPolicy> {
  if (file !== undefined) return loadCompiledPolicy(file);
  const { compilePolicy } = await import('./compile.ts');
  return compilePolicy();
}

/**
 * The hook without process I/O: takes the arguments and stdin text, returns what to write
 * and the exit code. Never throws.
 */
export async function guardHook(
  args: string[],
  stdin: string,
  env: GuardEnv = process.env.TMPDIR ? { tmpdir: process.env.TMPDIR } : {},
): Promise<HookResponse> {
  let policy: CompiledPolicy;
  try {
    policy = await policyFor(policyArg(args));
  } catch (error) {
    return broken((error as Error).message);
  }
  let input: unknown;
  try {
    input = JSON.parse(stdin);
  } catch (error) {
    log.warn(`ats guard: stdin is not valid JSON, letting it through: ${(error as Error).message}`);
    return { code: 0, stdout: '', stderr: '' };
  }
  if (typeof input !== 'object' || input === null) return { code: 0, stdout: '', stderr: '' };
  return hookResponse(evaluate(input as GuardInput, policy, env));
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}

/** Entry point for `ats guard`. Returns the exit code: 0 (ok or ask) or 2 (blocked). */
export async function run(args: string[]): Promise<number> {
  if (args.includes('--help') || args.includes('-h')) {
    out(USAGE);
    return 0;
  }
  let stdin = '';
  try {
    stdin = await readStdin();
  } catch (error) {
    log.warn(`ats guard: could not read stdin, letting it through: ${(error as Error).message}`);
  }
  const response = await guardHook(args, stdin);
  if (response.stdout) process.stdout.write(response.stdout);
  if (response.stderr) process.stderr.write(response.stderr);
  return response.code;
}
