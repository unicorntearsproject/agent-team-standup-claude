/** Typed errors shared by every command. */

/** The command line was wrong: the CLI prints the message and exits 64. */
export class UsageError extends Error {
  override name = 'UsageError';
}

/** A team's configuration is invalid; `problems` lists every problem found, not just the first. */
export class ConfigError extends Error {
  override name = 'ConfigError';
  readonly problems: string[];
  constructor(file: string, problems: string[]) {
    super(`${file}:\n  - ${problems.join('\n  - ')}`);
    this.problems = problems;
  }
}

/**
 * How the CLI reports a thrown error: the lines to log and the exit code. Usage and
 * configuration errors are the person's to fix, so they get their message only (64 and 1);
 * anything else is a bug, so its stack is kept, at debug level.
 */
export function errorReport(error: unknown): { lines: string[]; debug?: string; code: number } {
  if (error instanceof UsageError) {
    return { lines: [error.message, 'Run `ats --help` for usage.'], code: 64 };
  }
  if (error instanceof ConfigError) return { lines: [error.message], code: 1 };
  if (error instanceof Error) {
    return error.stack
      ? { lines: [error.message], debug: error.stack, code: 1 }
      : { lines: [error.message], code: 1 };
  }
  return { lines: [String(error)], code: 1 };
}
