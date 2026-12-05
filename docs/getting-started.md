# Getting started

- **Owner:** Unicorn Tears Project
- **Status:** Maintained
- **Last updated:** 2026-12-02

How a person sets up a team by hand. Most people instead ask an agent to do it: see [Setup for agents](setup-for-agents.md).

## What you need

- Node.js 22.18 or later, and Yarn 4 through corepack: `corepack enable`. Node 25 and later don't include corepack; install it first with `npm install -g corepack`.
- Claude Code (the `claude` command, the desktop app, or the VS Code extension).
- git.
- Optional: the AWS CLI, if you want the in-flight board hosted on AWS ([board](board.md)).

## Where the team goes

A team is its own folder, usually its own git repository, **beside** the projects it works on:

```text
work/
├── acme-web/        a project
├── acme-infra/      another project
└── acme-team/       the team: team.toml, overrides/, notes/, and generated roles/
```

One team can serve several projects. `team.toml` lists each one by its path relative to the team folder. A team folder inside a single project (`acme-web/team/`) also works; give the project's path as `..`.

## Create the team

From the parent folder:

```sh
npx -y github:unicorntearsproject/agent-team-standup-claude init acme-team
```

`ats init` asks a few questions about the team, then one add-or-skip question per role. The Strategist is always on. The hub role is offered only if you use the shared wiki hub. Init then writes the team's files, runs `yarn install`, and runs `yarn ats prepare` to generate the role folders.

To try it from a local checkout of the framework, pass `--framework portal:/path/to/checkout`. A `link:` path is refused, because it installs no `ats` command.

## Start working

```sh
cd acme-team
yarn ats start strategist
```

The Strategist is the session you talk to. It starts the other roles when they are needed and passes your decisions to them. How sessions are laid out depends on your front-end: see [Front-ends](front-ends.md).

The first time Claude Code opens a role folder, it asks whether you trust it. Say yes. Until you do, Claude Code ignores the project folders the role is allowed to read.

## Keep it healthy

- Change the team only in `team.toml` and `overrides/`, then run `yarn ats prepare`. Never edit files under `roles/`: they are regenerated. See [Configuration](configuration.md).
- `yarn ats doctor` checks the tools, the projects, and whether `roles/` is up to date, and says how to fix each problem.
- To upgrade the framework, give Yarn the full spec (plain `yarn up agent-team-standup` can't re-resolve a GitHub dependency), then regenerate:

  ```sh
  yarn up "agent-team-standup@github:unicorntearsproject/agent-team-standup-claude#main"
  yarn ats prepare
  ```

- Commit `team.toml`, `overrides/`, `notes/`, `package.json` and `yarn.lock`. `roles/`, `.ats/` and `hub/` are ignored.
