#!/usr/bin/env node
/**
 * Entry point of the `ats` command line. Dispatches to one module per command and turns
 * thrown `UsageError`s into a usage message with exit code 64; any other error is logged
 * and exits 1. Each command module exports `run(args): Promise<number>` (its exit code).
 */
import { commands } from './commands.ts';
import { UsageError } from './errors.ts';
import { log, out } from './log.ts';
import { VERSION } from './version.ts';

function help(): void {
  out(`ats ${VERSION}: stand up and run a team of Claude Code agents\n`);
  out('Usage: ats <command> [options]\n');
  for (const [name, command] of Object.entries(commands)) {
    out(`  ${name.padEnd(14)}${command.summary}`);
  }
  out("\nRun `ats <command> --help` for a command's options.");
}

async function main(argv: string[]): Promise<number> {
  const [name, ...rest] = argv;
  if (!name || name === '--help' || name === '-h' || name === 'help') {
    help();
    return 0;
  }
  if (name === '--version' || name === '-v') {
    out(VERSION);
    return 0;
  }
  const command = commands[name];
  if (!command) throw new UsageError(`unknown command: ${name}`);
  return command.run(rest);
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    if (error instanceof UsageError) {
      log.error(error.message);
      log.error('Run `ats --help` for usage.');
      process.exitCode = 64;
      return;
    }
    log.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
    process.exitCode = 1;
  },
);
