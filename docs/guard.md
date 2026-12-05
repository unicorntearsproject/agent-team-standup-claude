# The safety guard

- **Owner:** Unicorn Tears Project
- **Status:** Maintained
- **Last updated:** 2026-12-02

The guard is a Claude Code `PreToolUse` hook on the Bash and PowerShell tools. Before an agent runs a shell command, the guard checks it and does one of three things:

- **ok:** the command runs.
- **ask:** the command stops until a person approves it.
- **block:** the command doesn't run, and the agent is told why.

It works in every permission mode: manual, auto and bypass.

The rules live in one file, [framework/guard/policy.toml](../framework/guard/policy.toml). `ats prepare` compiles them, plus a team's own settings, into a JSON policy for each role. The same compiled rules produce the `ask` and `deny` lists in each role's generated `.claude/settings.json`, so the guard and the settings can't drift apart ([ADR 0003](adr/0003-one-source-of-truth.md)).

## What it blocks

These never run, whatever the mode. They are in the `core` pack, which is always on.

- Wiping `/` or the home folder.
- Disk tools: `mkfs`, `fdisk`, `dd if=`.
- Force-pushing `main`, `master`, `production` or `deploy`.
- Piping a download into a shell (`curl ... | sh`).
- **Deleting folders:** `rm -r`, `find ... -delete`, `Remove-Item -Recurse`, `rmdir /s`, `rmtree`, `rimraf`, `rmSync`, `xargs rm` and the like. Shell and Windows path translation can turn a harmless-looking delete into a disaster.
  - **Temp folders:** an agent may remove its own temporary work under a temp folder, written out in full. For example `/tmp/<folder>`, `/var/tmp/<folder>`, or `C:\Users\<you>\AppData\Local\Temp\<folder>` (also written `/c/Users/...` or `/mnt/c/Users/...`). The path must have no variables, no `..`, no `%VAR%` and no wildcard at the top level.
  - **A folder the command just made:** `d=$(mktemp -d); trap 'rm -rf "$d"' EXIT` passes when the variable is quoted, every assignment to it is a `mktemp -d` in a temp folder (or a delete root), and the command never reassigns it or sets `TMPDIR`. With no folder given, `mktemp` uses `TMPDIR`, so the hook's `TMPDIR` must be a temp folder too (unset means `/tmp`).
  - **The team's delete roots:** folders listed in [`delete_roots`](#delete-roots). Off unless a team lists some.
  - **`git rm -r`** without `-f` or `--force` is not treated as a delete: it removes only tracked, unmodified files, which git can restore. `git rm -rf` is still blocked, since the force flag discards uncommitted edits.
  - Each piece of a compound command is checked, so `cd x && rm -r y` is caught.
  - Text that only mentions a folder delete, such as `grep "rm -rf" docs/`, is blocked too. This is on purpose: it fails safe. To write about one, for example in a commit message, put the text in a file and pass the file (`git commit -F <file>`).

## What it asks about

The other destructive commands stop for a person's OK. Which ones depends on the packs that are on (below). For each of these commands, the guard also checks two things.

- **A plain-English description.** The approval prompt shows the Bash tool's `description`, so it must:
  - name a place, such as production, live site, staging, dev, local, this machine, every environment, all environments, GitHub or the cloud account;
  - say whether the change can be undone, for example "It can be rolled back", "It can't be undone" or "Read-only, changes nothing".

  If it doesn't, the guard sends the command back so the agent can rewrite the description. Example: "Release the login fix to the live site. It can be rolled back."
- **It runs alone.** Claude Code's settings `ask` patterns only match a command run on its own. With `cd x && ...` in front, the command could run without asking. So the guard sends back any command that needs a person's OK and contains `&&`, `||`, `;`, `|`, a lone `&`, `$( )` or backticks. Use absolute paths or `git -C` instead of `cd`.

In the PowerShell tool, these commands are blocked instead of asking, because the settings `ask` patterns are written for Bash. The agent is told to use the Bash tool.

The same commands are also in the generated settings `ask` list. In auto mode, Claude Code may approve a hook's "ask" by itself, but a settings `ask` rule always prompts.

The generated settings `deny` list also stops every role from reading `.env` files, `*.pem` keys, `id_rsa*` keys and `credentials` files.

## Packs

| Pack | On by default | What it covers |
| --- | --- | --- |
| `core` | always | The blocks above. Can't be turned off. |
| `git` | yes | Force-push, `reset --hard`, `clean`, `rebase`, `filter-branch`, `filter-repo`, branch deletes. |
| `sql` | yes | `DROP`, `TRUNCATE`, `DELETE FROM`, `UPDATE ... SET`; every `psql` session needs a description. |
| `terraform` | yes | Terraform, OpenTofu and Terragrunt `apply`, `destroy`, `import` and state changes. |
| `aws` | yes | AWS CLI calls that change something (`delete-*`, `create-*`, `put-*` and so on), S3 deletes and moves. |
| `kubernetes` | yes | `kubectl delete`, `apply`, `scale`; `helm uninstall`, `delete`, `upgrade`. |
| `rails` | no | `rake` or `rails db:drop`, `db:reset`, `db:rollback`, `db:schema:load`, `db:purge`; scripts run with `APPLY=1`. |
| `stripe` | no | Stripe CLI and API calls that create, change, refund or cancel. |
| `email` | no | `sendmail`, `mail -s`, the Mandrill send API. |

The exact patterns are in [policy.toml](../framework/guard/policy.toml).

## Changing it for a team

A team sets its guard in the `[guard]` section of `team.toml`, then runs `ats prepare`.

```toml
[guard]
# Replaces the default packs. Must include "core".
packs = ['core', 'git', 'sql', 'terraform', 'aws', 'stripe']
# Replaces the default place words a description may name.
where = ['production', 'staging', 'dev', 'this machine', 'github']

# A rule of the team's own: ask before the deploy script runs.
[[guard.rules]]
id = 'deploy-script'
kind = 'ask'
pattern = '(^|/)deploy\.sh'
settings = ['Bash(./deploy.sh*)', 'Bash(*/deploy.sh*)']
reason = 'running the deploy script'

# And one that never runs.
[[guard.rules]]
id = 'no-npm-install'
kind = 'block'
pattern = '(^|\s)npm\s+(install|i|ci)(\s|$)'
reason = 'npm installs (this team uses yarn)'
```

### Delete roots

A team can name folders where folder deletes are allowed, such as its own scratch folder or a build output folder inside a project:

```toml
[guard]
delete_roots = ['/srv/scratch/acme', '/home/alex/code/acme-web/out']
```

- A delete passes only if **every** target is a root or inside one. One target outside makes the whole command blocked.
- Relative targets are resolved against the session's working folder, so `rm -rf out` passes in `acme-web/` with the root above. Without a working folder from Claude Code, relative targets are blocked.
- Symlinks are followed: a link inside a root that points outside it is blocked.
- Variables, `~` and `..` never pass. A wildcard may only appear below the root, so `rm -rf out/*` passes and `rm -rf /srv/*` doesn't.
- `ats prepare` refuses a root that isn't absolute, is written with variables, `~`, wildcards or `..`, is fewer than two levels deep (`/`, `/srv`), or holds the home folder, the team folder or one of its projects. A root inside a project is fine.
- Matching compares paths as written, so on a case-sensitive file system, list a folder with its exact case.

A rule has these fields:

- **`id`:** a unique name. It can't reuse a framework rule's id.
- **`kind`:** `block` (never runs) or `ask` (stops for a person's OK).
- **`pattern`:** a JavaScript regular expression. It is matched against the whole command text and ignores case. Use single-quoted TOML strings so backslashes are written once.
- **`settings`:** Claude Code permission patterns added to the settings `ask` list. A prompted `ask` rule needs at least one, so auto mode still prompts.
- **`reason`:** plain English, shown in the message.
- **`prompted`:** `ask` rules only, default `true`. When `false`, the command needs no description and may be part of a compound command.
- **`prompt`:** `ask` rules only. The expression that decides when the description and run-alone checks apply. It defaults to `pattern`.

`ats prepare` stops with a list of every problem it finds. Problems include an unknown pack, leaving out `core`, a bad regular expression, a missing field, a duplicate id, and a prompted `ask` rule with no settings pattern.

## How the hook runs

Each role's settings run `ats guard --policy <compiled-policy.json>`. Claude Code sends the tool call as JSON on stdin.

| Result | Exit code | Output |
| --- | --- | --- |
| ok | 0 | nothing |
| ask | 0 | `{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"..."}}` on stdout |
| block | 2 | the reason on stderr, which Claude Code shows to the agent |

If the policy file is missing or invalid, the guard **fails closed**. It blocks every command, with a message to run `ats prepare`. If the input on stdin isn't valid JSON, the command is let through with a warning, so a hook problem can't lock up the session. Without `--policy`, the guard uses the framework's default packs, which is handy for trying it out:

```bash
echo '{"tool_name":"Bash","tool_input":{"command":"rm -rf build/"}}' | ats guard; echo "exit $?"
```

## Testing

Every guard change adds a line to [test/guard/cases.tsv](../test/guard/cases.tsv). The file's header explains the format. In short, each line is the expected result (`ok`, `ASK`, `BLOCK` or `ERROR`), any options, then the command, separated by tabs:

```text
BLOCK	rm -rf build/
ok	rm -rf /tmp/x
BLOCK	PowerShell	Remove-Item -Recurse -Force C:\work\x
ASK	DESC:Delete the finished old-branch on GitHub. It can't be undone.	git push origin --delete old-branch
ok	PACKS:default	stripe refunds create --charge ch_1
```

Run the guard tests:

```bash
node --test "test/guard/**/*.test.ts"
```

`yarn check` runs them with everything else.
