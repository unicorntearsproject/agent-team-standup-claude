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
  init: lazy(
    'Create a team: setup questions, team files, install, prepare',
    () => import('./init/command.ts'),
  ),
  prepare: lazy('Generate the role folders from team.toml', () => import('./commands/prepare.ts')),
  start: lazy('Start a role in the terminal (claude)', async () => ({
    run: (await import('./commands/launch.ts')).start,
  })),
  open: lazy('Open a role, or all roles, in VS Code', async () => ({
    run: (await import('./commands/launch.ts')).open,
  })),
  'seed-sessions': lazy(
    'List every role in the session list of roles/, named (VS Code tabs)',
    () => import('./commands/seed.ts'),
  ),
  doctor: lazy(
    'Check the team setup and say how to fix problems',
    () => import('./commands/doctor.ts'),
  ),
  hub: lazy('Sync, check or clone the shared knowledge base', () => import('./hub/command.ts')),
  board: lazy('Check, render or publish the in-flight board', () => import('./commands/board.ts')),
  'secret-scan': lazy(
    'Find secrets in files before sharing them',
    () => import('./secrets/command.ts'),
  ),
  guard: lazy('The safety guard hook (run by Claude Code)', () => import('./guard/command.ts')),
  hook: lazy('The session hooks (run by Claude Code)', () => import('./hooks/command.ts')),
};
