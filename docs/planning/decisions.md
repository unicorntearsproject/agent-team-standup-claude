# Decision log

- **Owner:** Unicorn Tears Project
- **Status:** Maintained
- **Last updated:** 2026-12-25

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
| 2026-12-02 | The guard's "describe" rules from ADR 0003 are implemented as an optional `prompt` pattern on `ask` rules. A team that lists `packs` must include `core`. | agent |
| 2026-12-02 | Each role folder gets a copy of every rule file, so the links between rules work. The role file imports only its own rules. | agent |
| 2026-12-02 | Generated team files go under `roles/`, so the team rules (`roles/CLAUDE.md`) are a parent of every role folder. VS Code tab layout opens `roles/`. | agent |
| 2026-12-02 | The access-manager role is kept as an optional, generic "Access Manager" for IP allowlists, including the board's. | agent |
| 2026-12-02 | The board's AWS module defaults to a CloudFront Function IP allowlist (about $0/month); WAF is optional ([ADR 0005](../adr/0005-in-flight-board-hosting.md)). | agent |
| 2026-12-02 | Until the npm release, teams install the framework from GitHub (`github:…#main`). The scaffolded `.yarnrc.yml` approves that URL (Yarn 4.17 `approvedGitRepositories`). A `prepare` script builds `dist/` for npm and npx installs from git. Local checkouts use `portal:`; `link:` is refused because it installs no bin. | agent |
| 2026-12-02 | The guard hook command carries only `--policy`. Its strict argument parsing (fail closed) stays. | agent |
| 2026-12-02 | CI runs on Node 22, 24 and 26 and installs corepack explicitly, since Node 25+ no longer bundles it. | agent |
| 2026-12-04 | `ats seed-sessions` seeds one headless session per role (`--session-id`, `--name`, `/role`). It is never run automatically, since each role costs a model turn; it records a claim only after a run succeeds and skips roles that already have one. | owner (feature), agent (design) |
| 2026-12-04 | The repository is public. Before the switch, every commit was checked: noreply author only, no client or personal identifiers, and a secret scan of each commit's tree came back clean. npm publish and tagging are still waiting on the owner. | owner |
| 2026-12-04 | Seeding always uses each role's own model and effort; the `--model` override is removed, because a session keeps the model it was seeded on. `--fix-models` repairs sessions by resuming them for one turn on the right model. | owner (requirement), agent (design) |
| 2026-12-04 | An Infra role on opus/medium, suggested by default, is the only role that runs plans and applies. The infra rules follow the owner's standard infrastructure methodology, made anonymous and generic; the AWS-specific cost lists sit under their own heading. | owner (role, model), agent (design) |
| 2026-12-04 | First release, v0.1.0: tagged and published as a GitHub release, with the package tarball attached. npm publish waits only on an npm login. The README images load from GitHub, so the npm package leaves them out. The owner confirmed seeded sessions and restored tabs work in VS Code. | owner (go), agent (prep) |
| 2026-12-04 | Guard `delete_roots` (opt-in, per team), `git rm -r` without force as a non-delete, and `mktemp -d` variables, requested by a team Strategist to stop routine folder-delete stops. Guardrails beyond the request: symlinks followed, roots refused if too broad or holding home, the team or a project, and `git rm -rf` still blocked. The compiled policy field is optional, so the format stays 1 and upgrades never lock a team out. Version 0.2.0; tagging waits on the owner. | agent |
| 2026-12-05 | Only the Strategist asks the owner questions. The question tool is denied in every other role's settings and refused by a hook in the shared tab settings (an unclaimed tab may ask). Other roles route questions and permission requests to the Strategist; an approval it relays must quote the owner, and it never approves a destructive action itself. Claude Code's own permission prompts are unchanged: they stay in the role's session as the safety net. | owner (requirement), agent (design) |
| 2026-12-25 | One folder per product: the team folder holds the project repositories as subfolders ([ADR 0006](../adr/0006-one-folder-per-product.md)); sibling placement keeps working. | owner (requirement), agent (design) |
| 2026-12-25 | The team folder is the tab folder: ats generates the root `.claude/` (git-ignored) and writes a file there only if it is missing or still what ats wrote. Claims record their folder; claims without one ran in `roles/`. | owner (requirement), agent (design) |
| 2026-12-25 | Default models: lead and build opus·low, deep opus·xhigh, light sonnet·medium; Infra moves to light (sonnet·medium). Sub-agents unchanged (coder opus·low, helper sonnet·medium). Aliases, not pinned versions. | owner |
