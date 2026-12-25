/**
 * The interactive questions of `ats init`: a few about the team, then one add-or-skip
 * question per role. The Strategist is always on; the hub role is offered only with the hub.
 * The questions only collect answers; `checkAnswers` validates them like an answers file.
 */
import { readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface, type Interface } from 'node:readline/promises';
import { catalog } from '../catalog.ts';
import { FRONTENDS } from '../config/types.ts';
import { out } from '../log.ts';
import {
  type Answers,
  checkAnswers,
  DEFAULT_PACKS,
  defaultPrefix,
  OPTIONAL_PACKS,
} from './answers.ts';
import { type AwsRunner, checkAws, spawnAws } from './aws-check.ts';

export interface Prompter {
  ask(question: string, fallback?: string): Promise<string>;
  close(): void;
}

export function terminalPrompter(): Prompter {
  const rl: Interface = createInterface({ input: process.stdin, output: process.stdout });
  return {
    async ask(question, fallback) {
      const answer = (
        await rl.question(fallback ? `${question} [${fallback}] ` : `${question} `)
      ).trim();
      return answer || fallback || '';
    },
    close: () => rl.close(),
  };
}

async function yes(prompter: Prompter, question: string, fallback: boolean): Promise<boolean> {
  const answer = (await prompter.ask(`${question} (y/n)`, fallback ? 'y' : 'n')).toLowerCase();
  return answer.startsWith('y');
}

/** The git repositories directly inside `dir`, other than `skip`, sorted by name. */
function gitRepos(dir: string, skip?: string): string[] {
  try {
    return readdirSync(dir)
      .filter((name) => join(dir, name) !== skip)
      .filter((name) => {
        try {
          return statSync(join(dir, name, '.git')).isDirectory();
        } catch {
          return false;
        }
      })
      .sort();
  } catch {
    return [];
  }
}

/** Folders beside the team folder that are git repositories: likely projects. */
export function siblingRepos(teamDir: string): string[] {
  return gitRepos(dirname(teamDir), teamDir);
}

/**
 * The suggested project paths, relative to the team folder: repositories inside it (the
 * recommended single-folder layout), else repositories beside it.
 */
export function suggestedProjects(teamDir: string): string[] {
  const inside = gitRepos(teamDir);
  return inside.length > 0 ? inside : siblingRepos(teamDir).map((name) => `../${name}`);
}

async function askBoard(prompter: Prompter, runAws: AwsRunner): Promise<Answers['board']> {
  if (!(await yes(prompter, 'Keep an in-flight board of what everyone is working on?', true))) {
    return { enabled: false, hosting: 'wiki' };
  }
  if (
    !(await yes(
      prompter,
      'Host it as a private web page on your own AWS account (about $0/month)?',
      false,
    ))
  ) {
    return { enabled: true, hosting: 'wiki' };
  }
  const profile = await prompter.ask('AWS CLI profile to use:', 'default');
  const region = await prompter.ask('AWS region:', 'us-east-1');
  const check = checkAws(profile, region, runAws);
  for (const note of check.notes) out(`  ${note}`);
  if (check.missing.length > 0) out(`  Missing IAM permissions: ${check.missing.join(', ')}`);
  if (!check.ok) {
    out("  The AWS board can't be set up with this profile; using the wiki board instead.");
    return { enabled: true, hosting: 'wiki' };
  }
  out(
    `  AWS account ${check.account}: ready. The team starts on the wiki board; deploy the board module, then switch to AWS hosting (docs/board.md).`,
  );
  return { enabled: true, hosting: 'aws', aws: { profile, region } };
}

/** Asks every question and returns checked answers. */
export async function askAnswers(
  teamDir: string,
  prompter: Prompter,
  runAws: AwsRunner = spawnAws,
): Promise<Answers> {
  out('Setting up a team of Claude Code agents. Press Enter to take the suggestion in brackets.\n');
  const name = await prompter.ask('Team name:', 'My Team');
  const prefix = await prompter.ask('Session name prefix:', defaultPrefix(name));
  const owner = await prompter.ask('Your name (how the agents will refer to you):', 'the owner');
  const projectList = await prompter.ask(
    'Projects this team works on (paths from this folder, such as game or ../site, comma-separated):',
    suggestedProjects(teamDir).join(', '),
  );
  const projects = projectList
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => ({
      name:
        p
          .split(/[\\/]/)
          .filter((part) => part !== '..')
          .pop() ?? p,
      path: p,
    }));
  const frontend = await prompter.ask(
    `How will you run the sessions? (${FRONTENDS.join(' | ')})`,
    'cli',
  );
  const hubOn = await yes(
    prompter,
    'Use a shared wiki hub (agent-wiki, in its own git repository)?',
    true,
  );
  const hub: Answers['hub'] = { enabled: hubOn };
  if (hubOn) {
    const repo = await prompter.ask('Hub repository URL (empty to add later):', '');
    if (repo) hub.repo = repo;
  }
  const board = await askBoard(prompter, runAws);
  out('\nRoles: one question each. The Strategist is always on.');
  const roles = ['strategist'];
  for (const role of catalog().values()) {
    if (role.required || (role.needs === 'hub' && !hubOn)) continue;
    if (await yes(prompter, `Add ${role.title}? ${role.summary}`, role.suggested))
      roles.push(role.id);
  }
  const extra = await prompter.ask(
    `Extra guard packs (${OPTIONAL_PACKS.join(', ')}; comma-separated, or none):`,
    'none',
  );
  const packs = [
    ...DEFAULT_PACKS,
    ...extra
      .split(',')
      .map((p) => p.trim())
      .filter((p) => p && p !== 'none'),
  ];
  return checkAnswers(
    { name, prefix, owner, projects, frontend, hub, board, roles, packs: [...new Set(packs)] },
    'your answers',
  );
}
