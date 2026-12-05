/**
 * `ats board …` inside a team: fills in the board's folder, stages and AWS target from
 * team.toml, then hands over to the board command. Options given on the command line win.
 * Outside a team it passes the arguments through unchanged.
 */
import { join } from 'node:path';
import { run as boardRun } from '../board/command.ts';
import { findTeamRoot, loadTeam } from '../config/load.ts';
import { STATE_DIR } from '../paths.ts';

function has(args: string[], flag: string): boolean {
  return args.some((arg) => arg === flag || arg.startsWith(`${flag}=`));
}

/** The arguments with team defaults added for any option not already given. */
export function withTeamDefaults(args: string[], root: string | undefined): string[] {
  const team = args.indexOf('--team');
  const teamDir = team >= 0 ? args[team + 1] : root;
  const rest =
    team >= 0 ? args.filter((_, index) => index !== team && index !== team + 1) : [...args];
  if (!teamDir) return rest;
  const config = loadTeam(teamDir);
  const extra: string[] = [];
  const add = (flag: string, value: string | undefined) => {
    if (value !== undefined && !has(rest, flag)) extra.push(flag, value);
  };
  add('--board', join(config.root, config.hub.dir, 'board'));
  add('--out', join(config.root, STATE_DIR, 'board'));
  add('--stages', config.board.stages.join(','));
  add('--done', config.board.done_stage);
  if (rest[0] === 'publish' && config.board.aws) {
    const aws = config.board.aws;
    add('--bucket', aws.bucket || undefined);
    add('--prefix', aws.prefix);
    add('--profile', aws.profile);
    add('--region', aws.region);
    add('--distribution', aws.distribution);
  }
  return [...rest, ...extra];
}

export async function run(args: string[]): Promise<number> {
  if (args.includes('--help') || args.includes('-h')) return boardRun(args);
  return boardRun(withTeamDefaults(args, findTeamRoot(process.cwd())));
}
