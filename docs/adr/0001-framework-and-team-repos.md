# ADR 0001: The framework and each team live in separate repositories

- **Date:** 2026-12-02
- **Status:** Accepted. Its placement part (team beside its projects) is superseded by [ADR 0006](0006-one-folder-per-product.md).

## Context

A team of Claude Code agents needs two kinds of files:

- **Framework files:** the generic team rules, role briefs, the safety guard, templates and tooling.
- **Team files:** the team's own facts. These are its projects, people, environments, model choices and rule additions.

In the system this project grew from, both kinds lived in one repository. Every machine pulled rule changes for everyone. Local edits had to be merged by hand into the shared copy, and machines quietly ran on older rules. Product facts sat in the same files as generic rules, so nothing could be shared or upgraded cleanly.

## Decision

- The framework is this repository, published as the `agent-team-standup` package with the `ats` CLI.
- A team keeps a small repository of its own, created by `ats init`. It holds:
  - `team.toml`
  - `product.md` notes for each project
  - role overrides
  - person profiles
  - the hub checkout
- The team repository adds the framework as a yarn dependency. Until it is published to npm, that dependency is a git URL.
- Role folders are generated from the framework plus the team's files, and are git-ignored.
- The team repository usually sits beside its projects in their shared parent folder. `team.toml` lists the projects by relative path, so one team can serve several projects.
- A team that serves only one project can instead live in a subfolder of that project.

## Consequences

- An upgrade is `yarn up agent-team-standup` and then `ats prepare`. There is no merge, because team files and framework files never overlap.
- Team facts never enter the public framework repository. Improvements go upstream as clean pull requests.
- Each team needs one more small repository. `ats init` scaffolds it.
- Generated files must never be edited by hand. `ats doctor` reports any drift.

## Alternatives

- **A fork with a team overlay folder.** Every upgrade becomes a merge, and team facts end up mixed into a framework fork. Rejected.
- **A git submodule.** Pinning and upgrading are clumsy, and it still needs a build step. Rejected in favour of a package dependency.

## Related

- [ADR 0003: One source of truth, generated role folders](0003-one-source-of-truth.md)
