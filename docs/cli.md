# The ats command

- **Owner:** Unicorn Tears Project
- **Status:** Maintained
- **Last updated:** 2026-12-02

In a team folder, run it as `yarn ats <command>`. Every command takes `--help`. Commands that work on a team find `team.toml` in the current folder or a parent, or take `--team DIR`.

| Command | What it does |
| --- | --- |
| `ats init [DIR] [--answers FILE] [--framework SPEC] [--no-install]` | Creates a team: asks the setup questions (or reads an answers file), writes the team files, then runs `yarn install` and `yarn ats prepare`. See [Getting started](getting-started.md) and [Setup for agents](setup-for-agents.md). |
| `ats prepare [role…] [--check]` | Generates `roles/` from `team.toml`. Only changed files are rewritten. `--check` writes nothing and exits 1 if anything is out of date. |
| `ats start <role> [-- claude options]` | Prepares the role, then runs `claude` in its folder with its session name, model and effort. |
| `ats open [role]` | Opens a role's folder in a new VS Code window, or with no role the `roles/` folder for a tab per role. See [Front-ends](front-ends.md). |
| `ats seed-sessions [--force] [--dry-run]`, `ats seed-sessions --fix-models [role…]` | Puts every role in the session list of `roles/`, named and briefed, on its own model and effort, for the VS Code tab layout: one short billed turn per role. `--fix-models` puts claimed sessions back on their roles' models. See [Front-ends](front-ends.md). |
| `ats doctor` | Checks the tools, the projects, the hub and whether `roles/` is up to date, and says how to fix each problem. |
| `ats hub sync\|health\|clone [--no-wiki]` | The shared knowledge base: sync it with its remote, check its health, or clone it. |
| `ats board check\|render\|publish` | The in-flight board: validate it, render it to HTML, or publish it. See [In-flight board](board.md). |
| `ats secret-scan PATH…` | Finds secrets in files before they're shared. Exit 0 clean, 1 found, 2 error. |
| `ats guard [--policy FILE]` | The safety guard hook. Claude Code runs it before every shell command. See [Safety guard](guard.md). |
| `ats hook …` | The session hooks Claude Code runs: session names, briefs, hub sync, and the tab layout's question-tool gate. Generated into each role's settings; not run by hand. |

## Exit codes

- `0`: success.
- `1`: the command ran and found a problem (for example, `prepare --check` or `doctor`).
- `2`: blocked (`guard`) or an error (`secret-scan`).
- `64`: wrong usage.

## Logging

Diagnostics go to stderr. Set `ATS_LOG_LEVEL` to `debug`, `info`, `warn` or `error`. Command output goes to stdout. An unexpected error prints its message; run again with `ATS_LOG_LEVEL=debug` to see its stack trace.
