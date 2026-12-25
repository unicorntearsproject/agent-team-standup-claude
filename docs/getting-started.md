# Getting started

- **Owner:** Unicorn Tears Project
- **Status:** Maintained
- **Last updated:** 2026-12-25

How a person sets up a team by hand. Most people instead ask an agent to do it: see [Setup for agents](setup-for-agents.md).

## What you need

- Node.js 22.18 or later, and Yarn 4 through corepack: `corepack enable`. Node 25 and later don't include corepack; install it first with `npm install -g corepack`.
- Claude Code (the `claude` command, the desktop app, or the VS Code extension).
- git.
- Optional: the AWS CLI, if you want the in-flight board hosted on AWS ([board](board.md)).

## Where the team goes

**One folder per product, holding everything.** The team folder is the product's folder, and the project repositories live inside it ([ADR 0006](adr/0006-one-folder-per-product.md)):

```text
acme/                the team: team.toml, notes/, overrides/, generated roles/
├── web/             a project, its own git repository
└── infra/           another project, its own git repository
```

`team.toml` lists each project by its path from the team folder (`web`). `ats init` adds each project inside the team folder to the team's `.gitignore`, so the team repository never tracks a project's files. Projects elsewhere also work (`../site`, or an absolute path) when one project is shared by several teams.

A JavaScript project inside the team folder needs its own `yarn.lock` (an empty file will do). Without it, Yarn treats the project as part of the team's own install.

## Create the team

Create the product folder and clone or `git init` its projects inside it, then run init in it:

```sh
mkdir acme && cd acme
git clone <web repository> web
npx -y github:unicorntearsproject/agent-team-standup-claude init .
```

`ats init` asks a few questions about the team, then one add-or-skip question per role. The Strategist is always on. The hub role is offered only if you use the shared wiki hub. Init then writes the team's files, runs `yarn install`, and runs `yarn ats prepare` to generate the role folders.

To try it from a local checkout of the framework, pass `--framework portal:/path/to/checkout`. A `link:` path is refused, because it installs no `ats` command.

## Start working

```sh
cd acme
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
