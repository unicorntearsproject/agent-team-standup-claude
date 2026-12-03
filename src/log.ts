/**
 * Output and diagnostics for the `ats` CLI.
 *
 * `out` is the command's real output (what the user asked for) and goes to stdout.
 * `log` is diagnostics and goes to stderr, filtered by the `ATS_LOG_LEVEL` environment
 * variable (`debug`, `info`, `warn`, `error`; default `info`). Hooks read stdout, so
 * diagnostics must never go there.
 */

const LEVELS = ['debug', 'info', 'warn', 'error'] as const;
export type Level = (typeof LEVELS)[number];

function threshold(): number {
  const wanted = (process.env.ATS_LOG_LEVEL ?? 'info').toLowerCase();
  const index = LEVELS.indexOf(wanted as Level);
  return index === -1 ? 1 : index;
}

function emit(level: Level, message: string): void {
  if (LEVELS.indexOf(level) < threshold()) return;
  const prefix = level === 'info' ? '' : `${level}: `;
  process.stderr.write(`${prefix}${message}\n`);
}

export const log = {
  debug: (message: string) => emit('debug', message),
  info: (message: string) => emit('info', message),
  warn: (message: string) => emit('warn', message),
  error: (message: string) => emit('error', message),
};

/** Writes a line of the command's output to stdout. */
export function out(line = ''): void {
  process.stdout.write(`${line}\n`);
}
