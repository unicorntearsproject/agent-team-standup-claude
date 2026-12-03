/**
 * The command table. Each entry is loaded lazily so `ats guard`, which runs before every
 * shell command an agent makes, only pays for its own module.
 */

export interface Command {
  summary: string;
  run(args: string[]): Promise<number>;
}

function lazy(
  summary: string,
  load: () => Promise<{ run(args: string[]): Promise<number> }>,
): Command {
  return { summary, run: async (args) => (await load()).run(args) };
}

export const commands: Record<string, Command> = {};
