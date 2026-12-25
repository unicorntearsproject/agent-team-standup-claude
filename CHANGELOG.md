# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Guard: `[guard] delete_roots` lets a team name absolute folders where folder deletes are allowed, besides temp folders. Every target must resolve, symlinks followed, inside a root; `ats prepare` refuses roots that are too broad or hold the home folder, the team or a project. Off by default.
- Guard: a quoted variable set from `mktemp -d` in a temp folder by the same command, as in `d=$(mktemp -d); trap 'rm -rf "$d"' EXIT`, may be deleted.

### Changed

- Default models: the `lead` and `build` tiers run on opus at low effort, `deep` on opus at xhigh, and the Infra role moves to the `light` tier (sonnet, medium). `fable` is no longer a default.
- The team folder itself works as the VS Code tab folder. `ats prepare` generates its `.claude/` (settings, team rules, `/role`, sub-agents) and never overwrites a file there that it didn't write. `ats open` opens the team folder, `ats seed-sessions` seeds there, and each claim records its folder so `--fix-models` resumes sessions made in `roles/` where they are. `ats doctor` warns when `.gitignore` doesn't list `/.claude/`; new teams get it.
- One folder per product: the recommended layout now puts the project repositories inside the team folder. `ats init` adds each project inside the team folder to its `.gitignore`, and interactive init suggests the repositories it finds inside the team folder first.
- Only the Strategist may use the question tool (AskUserQuestion). Every other role's settings deny it, the tab layout refuses it through a new `ats hook ask`, and the team rules send every question and permission request through the Strategist, tagged `[QUESTION]` or `[REQUEST]`, with relayed approvals quoting the owner.
- Guard: `git rm -r` without a force flag is no longer blocked as a folder delete; `git rm -rf` still is.

### Fixed

- Docs and `ats seed-sessions` now warn that seeded sessions belong to the `claude` command's stored sign-in and refuse to continue after the VS Code extension switches accounts; `/role` in new tabs avoids it.
- `ats seed-sessions` reported a role as failed when its seeding turn stopped at the turn limit, though the session was made and named. Such a run now counts as seeded.
- A configuration error printed a stack trace that buried the list of problems. Configuration and usage errors now print only their message; an unexpected error's stack is logged at debug level.

## [0.1.0] - 2026-12-04

### Added

- Project scaffold: the `ats` CLI entry point, the TypeScript, yarn and Biome setup, the docs index and ADRs 0001–0004.
- Framework catalog: team rules, safety rules, five area rules, 17 roles (each with a definition and a brief), templates and two sub-agent types, rendered with a small template language.
- `ats prepare`: generates every role folder from `team.toml`, including its brief, rules, settings (model, effort, guard, permissions, project folders), `.mcp.json` and sub-agents.
- `ats guard`: the safety guard hook, with rules in packs; the settings `ask` list is generated from the same rules.
- `ats hook`: session hooks that name each session for its role, a `/role` command for the VS Code tab layout, and hub sync at session start and after commits.
- `ats hub sync|health|clone`: the shared knowledge base, with automatic resolution of clashes in generated pages.
- `ats board check|render|publish`: the in-flight board, plus an optional AWS module (private S3, CloudFront, IP allowlist).
- `ats secret-scan`: finds secrets in files before they are shared.
- `ats init`: creates a team from setup questions (one add-or-skip per role) or from an answers file written by an agent, checks AWS access and IAM permissions before offering the AWS board, then installs and prepares.
- `ats start`, `ats open` and `ats doctor`: start a role in the terminal, open roles in VS Code, and check a team's setup.
- `ats seed-sessions`: puts every role in the VS Code session list for `roles/`, already named and briefed, on the model and effort chosen for that role, so the tab layout needs no `/role` round. `--fix-models` puts existing sessions back on their roles' models.
- An Infra role (opus, medium effort): the only role that plans and applies, with infra rules for the plan-before-apply workflow, what counts as the team's resources, approvals, cost limits, hosting and records. A new `[infra]` section in `team.toml` sets the tool (Terragrunt or Terraform), the cloud profile and region, and the name prefix and `Project` tag.
- CI on Node 22, 24 and 26: typecheck, lint, tests and build.
- Docs: getting started, setup for agents, front-ends, the `team.toml` reference and the CLI reference.

### Fixed

- `ats seed-sessions --model` seeded every role on one model, and sessions keep the model they were seeded on, so the models chosen per role were lost. The option is gone: seeding always uses each role's model and effort, and `--fix-models` repairs sessions seeded the old way.
- A team set up with AWS board hosting failed `ats prepare` with "board.aws.bucket must be a non-empty string", because the bucket only exists after the board module is deployed. `ats init` now starts such a team on the wiki board with the AWS settings ready, `ats doctor` says how to switch, and the bucket is required only once `hosting = "aws"`.

[Unreleased]: https://github.com/unicorntearsproject/agent-team-standup-claude/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/unicorntearsproject/agent-team-standup-claude/releases/tag/v0.1.0
