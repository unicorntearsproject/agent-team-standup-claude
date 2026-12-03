# Working on agent-team-standup

Rules for any agent or person changing **this framework repository**. Rules for the teams that the framework generates live in [framework/rules/](framework/rules/), not here.

## What this is

- `ats` is a TypeScript CLI. It generates and runs teams of Claude Code agents.
- `framework/` is the catalog the CLI renders from: rules, roles, templates, sub-agents and the guard policy.
- `modules/` holds optional add-ons, such as the AWS in-flight board.
- Start reading at [docs/README.md](docs/README.md).

## Commands

- `yarn install`: set up. Uses Yarn 4. Never use npm or pnpm to install, and never commit their lockfiles.
- `yarn build`: compiles `src/` into `dist/`.
- `yarn check`: typecheck, Biome lint and every test. Must be green before any commit.
- `yarn test`: `node:test` directly over `test/**/*.test.ts`.

## Rules

- **Anonymous by design.** No real person, company, product, domain, account ID or path in the catalog, examples, tests or docs. Use the example team in `examples/`, with placeholder names such as Acme and alex.
- **One home per fact.** Defaults live in `framework/`. Versions live in `package.json` and `src/version.ts`, which a test keeps in step. Guard rules live only in `framework/guard/policy.toml`.
- **Generated files are never edited by hand.** Change the source and the generator.
- **Output and diagnostics:** command output goes through `out()`, diagnostics through `log` (`src/log.ts`). Never call `console.*` directly; Biome enforces this. Hooks read stdout, so diagnostics never go there.
- **Files** stay at about 300 lines or less, with one responsibility each. State files are written atomically (`src/fsx.ts`).
- **Every change ships with tests.** Every bug fix ships with a regression test. Every guard change adds a case to `test/guard/cases.tsv`.
- **Docs change in the same commit as the code.** User-visible changes add a line to `CHANGELOG.md` under Unreleased. Architecture decisions get an ADR in `docs/adr/`.
- **SemVer.** Before 1.0, features bump MINOR and fixes bump PATCH, in both `package.json` and `src/version.ts`.
- **Dependencies:** only with a license on the accepted list. Record it in `THIRD_PARTY_LICENSES.md`.
