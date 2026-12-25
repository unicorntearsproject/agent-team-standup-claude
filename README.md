# agent-team-standup

![Assemble the crew: a Strategist at the center of a glowing network of specialist Claude Code agents, with a guard and a shared wiki hub](https://raw.githubusercontent.com/unicorntearsproject/agent-team-standup-claude/main/docs/assets/hero.png)

Stand up a team of Claude Code agents that work together like a real team. A Strategist plans and hands out work. Specialist roles each have their own brief. Shared team rules apply to everyone, a safety guard stops destructive commands for a human OK, and a shared wiki holds what the team knows.

> **Status:** pre-alpha (0.x). Everything below works; the public release is next ([roadmap](docs/planning/roadmap.md)).

## What you get

- **A team from a catalog of roles.** Setup asks one question per role: add or skip. The Strategist is always on.
- **Rules that load by themselves.** Team rules, the role's brief, rules for each kind of work, and the rules of each of your projects.
- **A safety guard** on every shell command. Folder deletes and a few never-right commands are blocked outright. Anything else destructive stops for your OK, in every permission mode.
- **A shared knowledge base** through [agent-wiki](https://github.com/xinhuagu/agent-wiki). It syncs at session start and after each commit, with no timers.
- **An in-flight board** showing what everyone is working on: a wiki page, or a private web page on your own AWS account.
- **Works in the CLI, the Claude desktop app and VS Code.** In VS Code, sessions name themselves, so you don't need `/rename`.

## How it fits together

Each product gets one folder that holds everything. The folder itself is the team, a small repository with a `team.toml` and the framework as a dependency, and your project repositories live inside it:

```text
~/projects/
  acme/             # your team: team.toml, notes, overrides, the hub
    web/            # your projects, each its own git repository, listed in team.toml
    infra/
```

`ats prepare` generates one folder per role, with its rules, guard and settings. You open a session in that folder in any front-end.

## Quick start

The easy way: ask an agent you already use to set up a team, pointing it at [docs/setup-for-agents.md](docs/setup-for-agents.md). By hand, from the product's folder, with its projects cloned inside it:

```sh
cd ~/projects/acme
npx -y github:unicorntearsproject/agent-team-standup-claude init .
yarn ats start strategist
```

Details: [Getting started](docs/getting-started.md).

## Documentation

[docs/README.md](docs/README.md) indexes every page.

## License

[MIT](LICENSE). Third-party licenses: [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

## Wire it or hire it

![Wire it or hire it: graph-based agent workflows compared with a team of role sessions, row by row, with the rule of thumb "Can you draw the process before it runs? Yes: wire a graph. No: hire a team."](https://raw.githubusercontent.com/unicorntearsproject/agent-team-standup-claude/main/docs/assets/graph-vs-team.png)
