# Third-party licenses

Every dependency this project uses, with its license and source. Update this file in the same commit that adds,
removes or upgrades a dependency.

## Runtime (installed with `ats`)

| Package | Version | License | Source |
| --- | --- | --- | --- |
| smol-toml | ^1.9.1 | BSD-3-Clause | https://github.com/squirrelchat/smol-toml |

## Development only

| Package | Version | License | Source |
| --- | --- | --- | --- |
| typescript | ^7.0.2 | Apache-2.0 | https://github.com/microsoft/TypeScript |
| @types/node | ^26.6.11 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| @biomejs/biome | ^2.6.9 | MIT OR Apache-2.0 | https://github.com/biomejs/biome |

## Used by generated teams, not bundled

| Package | Version | License | Source | Note |
| --- | --- | --- | --- | --- |
| @agent-wiki/mcp | 0.22.4 (default pin) | MIT (declared in its npm package) | https://github.com/xinhuagu/agent-wiki | Run by each team's `.mcp.json` through `npx`; never copied into this repo |
