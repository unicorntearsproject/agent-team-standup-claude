# Setup for agents

- **Owner:** Unicorn Tears Project
- **Status:** Maintained
- **Last updated:** 2026-12-25

The usual way to set up a team: a person asks an agent they already use to do it. If you are that agent, follow these steps in order. The person makes every choice; you collect their answers and run the commands.

## 1. Check the tools

Run each of these and stop if one fails, telling the person what to install:

```sh
node --version      # 22.18 or later
yarn --version      # 4.x; if missing or 1.x: corepack enable (no corepack? npm install -g corepack)
claude --version
git --version
```

## 2. Find the place

Each product gets one folder that holds everything: the team files at its top, and the project repositories inside it ([Getting started](getting-started.md#where-the-team-goes)). Ask the person:

- What is the product's folder? It becomes the team folder. Suggest one under their usual projects folder, named for the product.
- Which repositories should the team work on? List the git repositories already in that folder. A project that isn't there yet can be cloned or `git init`ed inside it before init. Don't create a remote repository without their go.

## 3. Ask the questions

Ask one question at a time, offering the suggestion in brackets:

1. **Team name**, and a short **session prefix** (suggest the initials, uppercased). Every session name starts with it, such as `AW Strategist`.
2. **Their name**, as the agents should refer to them.
3. **How they run sessions:** `cli` (terminal), `desktop` (the Claude desktop app), `vscode-windows` (a VS Code window per role), or `vscode-tabs` (one VS Code window, a Claude tab per role). See [Front-ends](front-ends.md).
4. **Shared wiki hub?** A git repository of shared knowledge, read through [agent-wiki](https://github.com/xinhuagu/agent-wiki). If yes, ask for the repository URL (it can be added later).
5. **In-flight board?** If yes: host it on their own AWS account? Only offer AWS if `aws sts get-caller-identity` works for a profile they name. The [board](board.md) page lists what the AWS module creates and costs.
6. **Roles: one add-or-skip question each.** Read the roles from `framework/roles/*/role.toml` in this repository (`title`, `summary`; `suggested = true` means suggest yes). Skip `strategist` (always on) and skip `hub` unless they chose the hub.
7. **Extra guard packs:** `kubernetes`, `rails`, `stripe`, `email` ([guard](guard.md)). The default packs are on already.

## 4. Write the answers file

Write the answers as JSON, outside any repository (for example, in your scratch folder):

```json
{
  "name": "Acme Widgets",
  "prefix": "AW",
  "owner": "Sam",
  "projects": [{ "path": "web" }, { "path": "infra" }],
  "frontend": "vscode-tabs",
  "hub": { "enabled": true, "repo": "git@example.com:acme/acme-hub.git" },
  "board": { "enabled": true, "hosting": "aws", "aws": { "profile": "acme", "region": "us-east-1" } },
  "roles": ["strategist", "hub", "code", "qa", "debugger"],
  "packs": ["core", "git", "sql", "terraform", "aws", "kubernetes"]
}
```

- Project paths are relative to the team folder. Projects inside it are added to its `.gitignore`.
- Leave out `hub.repo` if they don't have one yet.
- `board.hosting` is `wiki` or `aws`. `aws` needs `board.aws`.
- `packs` replaces the default list, so include the defaults you keep. `core` is always added.
- Optional: `people`, mapping each person's id to the roles they use, such as `{ "sam": ["strategist", "qa"] }`.

## 5. Run init

From anywhere:

```sh
npx -y github:unicorntearsproject/agent-team-standup-claude init <team-folder> --answers <answers.json>
```

Init checks the answers and lists every problem at once. Fix them and run it again. On success it has written the team files, installed the framework, and generated `roles/`.

## 6. Finish

- If they chose the hub with a repository: `cd <team-folder> && yarn ats hub clone`.
- If they chose the AWS board: the team starts on the wiki board. Walk them through [deploying the board module](board.md), then [switch on AWS hosting](board.md#switching-on-aws-hosting). The module creates billed (if tiny) resources in their account, so they approve that step themselves.
- Run `yarn ats doctor` and fix what it reports.
- Tell them how to start, for their front-end ([Front-ends](front-ends.md)). The usual first step is `yarn ats start strategist`.
- Delete the answers file.
