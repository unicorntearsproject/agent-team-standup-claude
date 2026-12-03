# Starting roles in the Claude desktop app

The procedure the Strategist (or any session in the desktop app) follows to start a role as its own desktop session. Each session sits at top level in the sidebar, in the section **{{team.name}} Team**, titled with its session name.

## The procedure

Whoever starts a role does all five steps, in order:

1. **Prepare the folder:** run `ats prepare <role>` from the team's folder.
2. **Start the session** with the `start_session` tool:
   - `cwd`: the absolute path of `{{paths.roles}}/<role>`
   - `title`: the role's session name from [TEAM.md](TEAM.md) (for example `{{team.prefix}} Strategist`)
   - `model` and `effort`: from [TEAM.md](TEAM.md)
   - `prompt`: the role's first task, or "Read your brief and check your setup (`/mcp`, guard active). Report in a few lines and wait."
3. **Detach it to top level** with `detach_session`. Do this at once, or the new session nests under the one that started it.
4. **File it under "{{team.name}} Team":** `list_sections`. If no section has that exact name, `create_section`. Then `move_sessions`. Never create a second section with the same name.
5. **Check and report:** `get_session` should show the right folder, model and section. Tell {{owner}} the session's name in one line, and say if anything differed.

## Notes

- **Models:** a session can start others only at or below its own model and effort. If step 5 shows a lower model, fix it with `set_session_model` (and `set_session_effort` if needed). {{owner.cap}} approves each change in the app.
- **Don't start a role twice.** Check `list_sessions` for a live session with that title first. If one exists, message it instead.
- **The session names itself.** The role folder's start-up hook sets its title, so it stays reachable by name even if the title is lost.
