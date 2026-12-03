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

export const commands: Record<string, Command> = {
  prepare: lazy('Generate the role folders from team.toml', () => import('./commands/prepare.ts')),
  hub: lazy('Sync, check or clone the shared knowledge base', () => import('./hub/command.ts')),
  board: lazy('Check, render or publish the in-flight board', () => import('./commands/board.ts')),
  'secret-scan': lazy(
    'Find secrets in files before sharing them',
    () => import('./secrets/command.ts'),
  ),
  guard: lazy('The safety guard hook (run by Claude Code)', () => import('./guard/command.ts')),
  hook: lazy('The session hooks (run by Claude Code)', () => import('./hooks/command.ts')),
};
