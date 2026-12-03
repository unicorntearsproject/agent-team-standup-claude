/**
 * Runs git with an argument list (never a shell string) in a given folder. Used by the hub
 * sync and health checks; tests point it at throwaway repositories.
 */
import { spawnSync } from 'node:child_process';

export interface GitResult {
  code: number;
  stdout: string;
  stderr: string;
}

export class Git {
  readonly cwd: string;
  constructor(cwd: string) {
    this.cwd = cwd;
  }

  /** Runs `git <args>`; never throws on a non-zero exit. */
  run(...args: string[]): GitResult {
    const result = spawnSync('git', args, {
      cwd: this.cwd,
      encoding: 'utf8',
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' },
      maxBuffer: 64 * 1024 * 1024,
    });
    if (result.error) return { code: 127, stdout: '', stderr: result.error.message };
    return { code: result.status ?? 1, stdout: result.stdout, stderr: result.stderr };
  }

  /** Runs git and returns trimmed stdout; throws with git's message on failure. */
  text(...args: string[]): string {
    const result = this.run(...args);
    if (result.code !== 0)
      throw new Error(`git ${args.join(' ')}: ${result.stderr.trim() || `exit ${result.code}`}`);
    return result.stdout.trim();
  }

  ok(...args: string[]): boolean {
    return this.run(...args).code === 0;
  }

  /** Non-empty lines of `git <args>` output. */
  lines(...args: string[]): string[] {
    return this.text(...args)
      .split('\n')
      .filter((line) => line !== '');
  }
}
