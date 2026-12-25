# ADR 0006: One folder per product, with the projects inside the team folder

- **Date:** 2026-12-25
- **Status:** Accepted. Supersedes the placement part of [ADR 0001](0001-framework-and-team-repos.md).

## Context

ADR 0001 put the team repository beside its projects in their shared parent folder. That works when the parent folder holds one product, as in the system this project grew from, where one product folder held the team and the product's repositories side by side. In a general projects folder holding many products, the same rule puts a team folder among dozens of unrelated repositories, and one product's pieces end up scattered.

## Decision

- **Each product gets one folder, and that folder is the team folder.** Its project repositories live inside it as subfolders, each its own git repository.
- `team.toml` lists those projects by their path inside the team folder (`web`, `apps/site`).
- `ats init` adds every project inside the team folder to the team's `.gitignore`. Interactive init suggests the repositories it finds inside the team folder first, and the ones beside it otherwise.
- Projects outside the team folder (`../site`, or an absolute path) still work, for a project shared by several teams.

## Consequences

- Opening, moving, backing up or archiving a product is one folder.
- The team repository and its projects are separate git repositories; the `.gitignore` entries keep the team from ever tracking project files.
- A JavaScript project inside the team folder needs its own `yarn.lock`, or Yarn treats it as part of the team's install.
- Existing teams beside their projects keep working unchanged.

## Alternatives

- **A plain parent folder holding the team and the projects as siblings.** It keeps everything together too, but adds a folder level that is neither the team nor a project. Still supported with `../` paths.
- **Git submodules for the projects.** Pinned commits get in the way of agents working on branches. Rejected.

## Related

- [ADR 0001: The framework and each team live in separate repositories](0001-framework-and-team-repos.md)
