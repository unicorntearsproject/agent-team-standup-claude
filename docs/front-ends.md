# Front-ends

- **Owner:** Unicorn Tears Project
- **Status:** Maintained
- **Last updated:** 2026-12-02

A team works in the Claude Code CLI, the Claude desktop app and VS Code. Set your usual one in `team.toml` under `[launch] frontend`. It changes the instructions the roles get, not what you're allowed to do.

Sessions message each other by **session name**, such as `ACME QA Team`. Every layout below names its sessions automatically, so you never have to `/rename` them by hand. The names come from hooks that `ats prepare` generates ([ADR 0004](adr/0004-front-ends-and-session-names.md)).

## Terminal (`cli`)

One terminal per role:

```sh
yarn ats start strategist
yarn ats start qa -- --continue     # anything after -- goes to claude
```

`ats start` regenerates the role's folder, then runs `claude` in it with the role's session name, model and effort.

## Claude desktop app (`desktop`)

Open the Strategist's folder (`roles/strategist`) as a session. The Strategist starts other roles as their own top-level sessions, filed under a sidebar section named after the team. The steps it follows are in the generated `roles/desktop-sessions.md`. Each role folder's start-up hook sets the session's title, so the name survives a restart.

## VS Code, a window per role (`vscode-windows`)

```sh
yarn ats open strategist     # a new window on roles/strategist
```

Open a Claude session in each window. The folder's start-up hook names it for the role.

## VS Code, one window with a tab per role (`vscode-tabs`)

```sh
yarn ats open                # the team folder in the current window
```

Open the team folder itself: `ats prepare` generates its `.claude/` folder (settings, the team rules, the `/role` command and the sub-agents; git-ignored), so a Claude tab started there works directly. The `roles/` folder works the same way, for teams that already keep their tabs there. A file in the team folder's `.claude/` that ats didn't write is never overwritten; `ats prepare` and `ats doctor` say when one is kept.

1. Open a new Claude tab.
2. Type `/role qa` (any role id from `roles/TEAM.md`). The tab is renamed `ACME QA Team` and gets the QA brief.
3. Repeat for each role you want open.

To skip step 2 for every role, run `yarn ats seed-sessions` once. It runs one short, hidden Claude turn per role in the team folder (`claude -p "/role <id>"` with a session id it picks and the role's session name), so each role shows up in the extension's session list already named and briefed. Click one to open it as a tab. Each session is seeded on its role's own model and effort from `TEAM.md`, because a session keeps the model its turns ran on; there is no option to seed on another model. It costs one model turn per role and prints the total. Roles that already have a session are skipped (`--force` seeds new ones; `--dry-run` only prints the commands).

**Seeded sessions belong to the terminal's sign-in.** `claude -p` runs with the `claude` command's own stored login, and Claude Code marks each session it makes as owned by that login. After the VS Code extension switches to another account, a seeded session refuses to continue ("this session can't continue on your current sign-in"), while sessions started in VS Code carry on. If you switch accounts, skip seeding and type `/role <name>` in new tabs instead; `/fork` copies a seeded session onto the current account. (Seen with Claude Code 2.1.358, 2026-12-25.)

VS Code lists sessions by folder, so sessions seeded in `roles/` by an earlier version stay in the session list of `roles/`. Keep opening `roles/` for those, or seed new sessions in the team folder with `--force`. `--fix-models` resumes each session in the folder it was made in.

If a role's session runs on the wrong model (for example, after you change its model in `team.toml`), `yarn ats seed-sessions --fix-models [role…]` resumes each claimed session for one short turn on its role's model and effort, which become the session's latest. Resuming re-reads the conversation, so it costs more than a seed, and more for long conversations.

When you reopen the folder later, VS Code restores the tabs and their conversations. Each restored tab gets its name back automatically on its first start-up or prompt, because the team remembers which conversation took which role (`.ats/sessions.json`). No `/rename` round needed.

Limits of this layout, which the per-role layouts don't have:

- All tabs share the `roles/` folder settings, so they run on the model you choose in the tab, not the role's model from `TEAM.md`. Switch with `/model` if the role calls for a different one.
- The guard and permissions are the team's, identical for every tab.
- The question tool can't be removed per tab, so a hook (`ats hook ask`) refuses it for any tab that claimed a role other than the Strategist. A tab with no role yet may still ask.

## Questions go through the Strategist

In every layout, only the Strategist can put a question to you with Claude Code's question tool (AskUserQuestion). The other roles' settings deny the tool, and the team rules tell them to send their questions and permission requests to the Strategist with a recommendation (`[QUESTION]` or `[REQUEST]`). The Strategist answers what it can, brings the rest to you, and passes your decision back word for word.

Claude Code's own permission prompts, such as a guard `ask`, still appear in the role's session and need you there.

## Trusting role folders

Claude Code asks once per folder whether you trust it. Accept it for each role folder (or for `roles/` in the tab layout). Until then, Claude Code ignores the folder's extra project folders, so the role can't read the projects.
