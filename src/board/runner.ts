/**
 * Runs external programs (the `aws` CLI) for the board. Always an argument array through
 * `child_process.spawn` with no shell, so no value can be read as shell syntax. Tests inject
 * their own `Runner` and never touch AWS.
 */
import { spawn } from 'node:child_process';

/** What a finished program returned. `code` is 127 when the program could not be started. */
export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

/** Runs `command` with `args` and resolves when it exits. Never rejects. */
export type Runner = (command: string, args: readonly string[]) => Promise<RunResult>;

/** The real runner: `spawn` without a shell, collecting stdout and stderr. */
export const spawnRunner: Runner = (command, args) =>
  new Promise((resolve) => {
    const child = spawn(command, [...args], { shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
      stderr += chunk;
    });
    child.on('error', (error) => resolve({ code: 127, stdout, stderr: error.message }));
    child.on('close', (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });

/** Shows an argument list as one line for people to read, quoting where needed. */
export function formatCommand(command: readonly string[]): string {
  return command
    .map((part) => (/^[\w@%+=:,./-]+$/.test(part) ? part : `'${part.replaceAll("'", `'\\''`)}'`))
    .join(' ');
}
