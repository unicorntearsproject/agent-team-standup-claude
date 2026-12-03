# ADR 0002: One cross-platform CLI in TypeScript on Node, managed with yarn

- **Date:** 2026-12-02
- **Status:** Accepted

## Context

The original tooling was written twice: once as bash scripts and once as PowerShell wrappers. The bash scripts needed `jq`, `flock` and GNU tools. Windows users needed Git Bash and, for the wiki tooling, WSL.

Every team already needs Node, because the agent-wiki MCP server runs through `npx`.

## Decision

- All tooling is one TypeScript CLI, `ats`, built with `tsc` and run on Node. The guard hook, the hub sync, the board renderer and the secret scan are all part of it.
- The minimum Node version is 22.18, the oldest maintained LTS that strips types by default, so tests run directly from `.ts` files. Development and CI use the current LTS.
- Yarn 4 is the package manager.
- Runtime dependencies are kept to a minimum. The only one so far is `smol-toml`, for reading `team.toml`.
- Tests use `node:test`.
- Biome lints and formats.

## Consequences

- One implementation runs on Linux, macOS and Windows. Hooks call `node <framework>/dist/cli.js <command>`, with no shell dependencies.
- Hook latency is one Node start, about 50 ms *(estimate)*. That is acceptable for a check that runs before each shell command.
- Contributors need Node and yarn. They need these anyway to run a team.

## Alternatives

- **Keep bash plus PowerShell.** Everything is written twice, and the shell dependencies keep breaking on Windows. Rejected.
- **Python via uv.** This adds a second runtime next to the Node that agent-wiki already needs. Rejected.

## Related

- [ADR 0001](0001-framework-and-team-repos.md)
