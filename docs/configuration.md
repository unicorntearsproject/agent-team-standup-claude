# Configuration: team.toml

- **Owner:** Unicorn Tears Project
- **Status:** Maintained
- **Last updated:** 2026-12-02

`team.toml` is the one file a team edits. `ats prepare` generates everything under `roles/` from it, the framework catalog, and the team's `overrides/`. Any key you leave out takes its default from the framework's [defaults.toml](../framework/defaults.toml). Unknown keys are errors, so a typo never fails silently. A complete example: [examples/acme-team/team.toml](../examples/acme-team/team.toml).

After any change, run `yarn ats prepare`. `yarn ats prepare --check` exits 1 if `roles/` is out of date, without writing anything.

## [team]

| Key | Default | Meaning |
| --- | --- | --- |
| `name` | required | The team's name, used in section titles and the roster. |
| `prefix` | required (`ats init` suggests the initials) | Starts every session name, as in `ACME QA Team`. Letters, digits, spaces, `_` or `-`; at most 16 characters. |
| `owner` | `"the owner"` | How the agents refer to the person they work for. |

## [[projects]]

One table per project the team works on.

| Key | Default | Meaning |
| --- | --- | --- |
| `path` | required | The project folder, relative to the team folder (`../acme-web`). |
| `name` | last part of `path` | A short name for the project. |
| `notes` | none | A file of team notes about the project, relative to the team folder. Every role file links to it. |

Every role may read and write the project folders: they are added to each role's allowed folders.

## [roles]

| Key | Default | Meaning |
| --- | --- | --- |
| `enabled` | `["strategist"]` | The roles on the team. `strategist` is always included. `hub` needs `[hub] enabled = true`. |

Each role's definition is in `framework/roles/<id>/role.toml`. Change one role in its own table:

```toml
[roles.code]
effort = "medium"     # also: model, tier, title, rules (area rules to load), mcp (servers)
```

## [tiers.\<name\>] and [agents.\<name\>]

Each role names a model tier. A tier sets `model` (a Claude Code model alias or ID) and `effort`. The defaults:

| Tier | Model · effort | Roles |
| --- | --- | --- |
| `lead` | opus · low | Strategist |
| `deep` | opus · xhigh | Auditor, Debugger, Security Response |
| `build` | opus · low | Code Team, Design UX, Experiments |
| `light` | sonnet · medium | QA, Doc Bot, Infra and the rest |

Remap a tier for the whole team:

```toml
[tiers.build]
model = "sonnet"
effort = "medium"
```

`[agents.coder]` and `[agents.helper]` set the model and effort of the two sub-agent types. `[subagents] max` (default 2) caps how many sub-agents a role runs at once.

## [conventions]

| Key | Default | Meaning |
| --- | --- | --- |
| `dev_branch` | `"main"` | The branch work merges into. |
| `environments` | `["local", "dev", "staging", "production"]` | The environments, in release order. |
| `production` | `"production"` | Which environment is live. |
| `bug_log` | `"docs/bug-log.md"` | Where bugs are logged, in each project. |
| `bug_prefix` | `"B-"` | Prefix for bug numbers. |
| `docs_root` | `"docs"` | Each project's docs folder. |
| `commit_prefix` | `""` | Put first on every commit's first line, such as `"[alex]"`. |

## [launch]

`frontend`: `cli`, `desktop`, `vscode-windows` or `vscode-tabs`. See [Front-ends](front-ends.md).

## [hub]

The shared knowledge base: a git repository checked out inside the team folder and read through agent-wiki.

| Key | Default | Meaning |
| --- | --- | --- |
| `enabled` | `false` | Turn the hub on. Every role then gets the agent-wiki MCP server. |
| `repo` | none | The hub repository's URL, used by `ats hub clone`. |
| `dir` | `"hub"` | Where the hub is checked out, in the team folder. |
| `branch`, `remote` | `"main"`, `"origin"` | What `ats hub sync` pulls and pushes. |
| `agent_wiki_version` | pinned | The agent-wiki version every role runs. |

## [board]

The in-flight board. Details and the AWS option: [In-flight board](board.md).

| Key | Default | Meaning |
| --- | --- | --- |
| `enabled` | `false` | Turn the board on. |
| `hosting` | `"wiki"` | `wiki` (a page in the hub) or `aws` (needs `[board.aws]`). |
| `stages` | `["proposed", "local", "dev", "staging", "production", "parked"]` | The board's columns. |
| `done_stage` | `"production"` | The stage that means done. Must be one of `stages`. |

`[board.aws]` takes `profile`, `region`, `bucket`, `prefix` (default `in-flight`), and optionally `distribution` and `url`, from the board module's outputs. `bucket` may be empty until `hosting = "aws"`: see [switching on AWS hosting](board.md#switching-on-aws-hosting).

## [infra]

How the team manages infrastructure. The infra rules and the Infra role read it.

| Key | Default | Meaning |
| --- | --- | --- |
| `tool` | `"terragrunt"` | `terragrunt` or `terraform`: every plan and apply goes through it. |
| `profile` | `""` | The cloud CLI profile, passed explicitly on every raw call. |
| `region` | `""` | The region, passed explicitly on every raw call. |
| `name_prefix` | team prefix, lowercased, plus `-` | With `project_tag`, what makes a resource the team's. Anything without both is never touched. |
| `project_tag` | team name, lowercased and hyphenated | The value of the `Project` tag on every resource. |

## [guard]

`packs`, `where`, `delete_roots` and `[[guard.rules]]`: see [Safety guard](guard.md#changing-it-for-a-team). `delete_roots` (default: none) lists absolute folders where folder deletes are allowed; see [delete roots](guard.md#delete-roots).

## [people.\<id\>]

`roles`: the roles that person uses. When someone says "this is sam, set up my roles", the Strategist starts only those.

## [mcp.\<name\>]

Adds or replaces an MCP server that roles can ask for by name: `command`, `args`, and optionally `env`. Never put a secret in `env`: use a variable from the environment instead.

## overrides/

Plain Markdown the team adds to generated documents:

- `overrides/team.md` is appended to the team rules (`roles/CLAUDE.md`).
- `overrides/<role>.md` is appended to that role's brief.
