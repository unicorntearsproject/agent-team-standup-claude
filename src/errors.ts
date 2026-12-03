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
