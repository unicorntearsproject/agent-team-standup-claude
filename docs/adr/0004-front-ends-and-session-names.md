# ADR 0004: Three front-ends; sessions get their names from hooks

- **Date:** 2026-12-02
- **Status:** Accepted

## Context

People run teams in three ways:

- the Claude Code CLI;
- the Claude desktop app;
- VS Code, often as one window with each session in an editor tab.

Roles find each other through cross-session messaging, which uses session names. Before this decision, every VS Code tab had to be renamed by hand with `/rename` each time the folder was reopened.

Two facts from the documentation, checked on 2026-12-02:

- Claude Code loads `CLAUDE.md` and `.claude/settings.json` from the folder a session starts in.
- A `SessionStart` or `UserPromptSubmit` hook may return `hookSpecificOutput.sessionTitle`, which has the same effect as `/rename`. Source: https://code.claude.com/docs/en/hooks.md

## Decision

- **A prepared role folder is the unit.** Each role folder carries everything the role needs, including its model and effort as settings keys. A session opened in it behaves the same in every front-end, and nothing depends on command-line flags.
- **The CLI front-end:** `ats start <role>` runs `claude` in the role folder with `--name`.
- **The desktop front-end:** a generated procedure that the Strategist follows. It starts each session in its role folder.
- **The VS Code front-end** has two layouts:
  - **One window per role.** `ats open <role>` opens the role folder in its own window.
  - **One window, a tab per role.** All tabs run in the team repository's root. To claim a role, a session types `/role <name>`. A `UserPromptSubmit` hook records the session's ID against that role in `.ats/sessions.json` (git-ignored), sets the session's title and loads the role's brief. When VS Code reopens and restores a tab, the `SessionStart` hook finds the session ID and puts the title and the brief back. No more `/rename`.
- **The prompts never set the model.** In the one-window layout the model is chosen per tab in the extension, and the role brief tells the agent which model it should run on.

## Consequences

- The naming hook runs on every session start and on every prompt. It must stay fast and must never block.
- The one-window layout shares one settings file. The guard and the permissions are identical for every role, but the model is not set automatically.
- How restored VS Code tabs report their session ID still needs a live check. The hook depends only on `session_id`, which the documentation gives for every hook event.

## Alternatives

- **The `agent` setting** (run the session as a custom agent). This replaces Claude Code's whole system prompt with the role brief. Rejected.
- **Asking people to `/rename`.** This is the chore this decision removes.

## Related

- [ADR 0003](0003-one-source-of-truth.md)
