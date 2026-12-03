# ADR 0003: One source of truth; role folders are generated

- **Date:** 2026-12-02
- **Status:** Accepted

## Context

The original system repeated the same facts in several places:

- Model choices appeared in four places: the team rules, the roster, each role's config and the sub-agent files.
- The guard hook's "ask" patterns and the settings `ask` list had to be kept in step by hand. If they drifted, one of them silently stopped protecting.

## Decision

- **Facts live in two places only.** Team facts live in `team.toml`. Framework defaults live in the catalog under `framework/`. That catalog holds the role definitions, the rule files, the templates, the sub-agent definitions, and the guard policy (`framework/guard/policy.toml`).
- **Guard rules come in packs.** Each rule in the guard policy states:
  - its kind: block, ask or describe;
  - the regular expression the guard matches;
  - the settings permission patterns generated from it.

  The settings `ask` list and the guard's checks are generated from the same entries, so they cannot drift. Rules are grouped into packs such as `git`, `sql`, `terraform`, `aws`, `kubernetes`, `stripe` and `email`. A team turns packs on or off, and can add its own rules in `team.toml`.
- **`ats prepare` renders each role folder.** A role folder contains:
  - `CLAUDE.md`: the team rules, the role brief, the team's override and imports of each project's rules;
  - `.claude/settings.json`: model, effort, permissions, hooks and extra directories;
  - `.mcp.json`;
  - `.claude/agents/`.

  Every generated file records the framework version and a content hash, so `ats doctor` can spot stale or edited files.

## Consequences

- Changing a model or a guard rule is a one-line edit followed by `ats prepare`.
- Generated files must not be edited by hand. Team-specific text goes in `team.toml` or in `overrides/<role>.md`.

## Alternatives

- **Copy files and use placeholders, as the original did.** This is what caused the drift. Rejected.

## Related

- [ADR 0001](0001-framework-and-team-repos.md)
