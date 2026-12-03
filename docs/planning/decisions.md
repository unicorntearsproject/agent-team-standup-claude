# Decision log

- **Owner:** Unicorn Tears Project
- **Status:** Maintained
- **Last updated:** 2026-12-02

Dated decisions, newest last. Each entry says who decided it: the owner or an agent. Decisions that shape the architecture get an [ADR](../adr/).

| Date | Decision | By |
| --- | --- | --- |
| 2026-12-02 | MIT license. Clean history. | owner |
| 2026-12-02 | The framework and each team live in separate repos ([ADR 0001](../adr/0001-framework-and-team-repos.md)). | owner |
| 2026-12-02 | One TypeScript/Node/yarn CLI ([ADR 0002](../adr/0002-typescript-cli.md)). | owner |
| 2026-12-02 | `team.toml` plus the framework catalog are the single source; role folders are generated ([ADR 0003](../adr/0003-one-source-of-truth.md)). | owner |
| 2026-12-02 | Setup asks add or skip for each role. The Strategist is always on. The hub role is offered only with agent-wiki. | owner |
| 2026-12-02 | The main setup path is an existing agent following `docs/setup-for-agents.md`. | owner |
| 2026-12-02 | Must work with the CLI, the desktop app and VS Code. Session names come from hooks ([ADR 0004](../adr/0004-front-ends-and-session-names.md)). | owner (goal), agent (design) |
| 2026-12-02 | The in-flight board can be hosted on AWS when the user wants it and has a working setup. The wiki board is the fallback. | owner |
| 2026-12-02 | The CLI is named `ats`. Team config is TOML (`smol-toml`). Minimum Node is 22.18; development uses the current LTS (26). | agent |
| 2026-12-02 | Commits in this repo use the GitHub noreply address, not a personal email. | agent |
| 2026-12-02 | Guard rules are grouped into packs a team can turn on or off. The settings `ask` list is generated from the same entries. | agent |
