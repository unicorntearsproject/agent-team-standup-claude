# Documentation

- **Owner:** Unicorn Tears Project
- **Status:** Maintained
- **Last updated:** 2026-12-02

Every page, with one line on what it covers.

## Using it

- [Getting started](getting-started.md): what you need, where the team folder goes, and creating a team by hand.
- [Setup for agents](setup-for-agents.md): the steps an agent follows to set up a team for a person; the usual way.
- [Front-ends](front-ends.md): running the team in the terminal, the desktop app, or VS Code (a window or a tab per role).
- [Configuration](configuration.md): every `team.toml` key and the `overrides/` folder.
- [The ats command](cli.md): every command, its options and exit codes.
- [Safety guard](guard.md): what the guard blocks and asks about, its rule packs, and how a team adds rules.
- [In-flight board](board.md): the board's data, the wiki and AWS hosting options, and publishing.
- [Roadmap](planning/roadmap.md): the build phases and where each one stands.

## Decisions

- [Decision log](planning/decisions.md): dated decisions, and whether the owner or an agent made each one.
- [ADR 0001](adr/0001-framework-and-team-repos.md): the framework and each team live in separate repositories.
- [ADR 0002](adr/0002-typescript-cli.md): one cross-platform CLI in TypeScript on Node, managed with yarn.
- [ADR 0003](adr/0003-one-source-of-truth.md): one source of truth; role folders are generated.
- [ADR 0004](adr/0004-front-ends-and-session-names.md): three front-ends, with session names set by hooks.
- [ADR 0005](adr/0005-in-flight-board-hosting.md): how the in-flight board is hosted on AWS, and why.
- [ADR 0006](adr/0006-one-folder-per-product.md): one folder per product; projects live inside the team folder.
