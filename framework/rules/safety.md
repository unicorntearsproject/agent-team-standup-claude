# Safety: destructive and irreversible actions

Every role loads this file. The guard hook and the generated settings back it up, but the rules apply even where they don't catch something.

## What the guard does (in every permission mode)

- **Folder deletes are blocked outright** (`rm -r`, `find … -delete`, `Remove-Item -Recurse`, `rmdir /s`, `rmtree`, …). Path translation on Windows can turn a harmless-looking delete into a disaster. If a folder really has to go, ask {{owner}} to delete it.
  - **The one exception** is your own temporary work under a temp folder, with the path written out in full. For example: `/tmp/<your-folder>`, or your scratchpad under `C:\Users\<you>\AppData\Local\Temp\…`. No variables, `..` or wildcards at the top level.
- **Other destructive commands stop for {{owner}}'s OK:**{{guard.ask_summary}}. Before you run one, double-check the target and do a dry run where one exists.
- **The approval prompt shows your command's description, so write it in plain English.** For every command that stops for an OK, the Bash `description` must say:
  - what will happen;
  - where ({{guard.where_examples}});
  - whether it can be undone.

  No run IDs, hashes or jargon. Example: "Delete the finished feature branch on GitHub. It can't be undone without a local copy." If the description doesn't say where and whether it can be undone, the guard sends the command back. Rewrite the description and run it again.
- **Run a command that needs an OK on its own.** No `cd … &&`, `;`, `|`, `||` or `$( )` around it. If anything comes before it, the prompt rules don't match and the command could run without asking. The guard sends such commands back. Use absolute paths or `git -C` instead of `cd`.
- **In the PowerShell tool, those commands are blocked** instead of asking. Run them with the Bash tool, where {{owner}} gets the prompt.
- **A few commands are never allowed:** wiping `/` or the home folder, disk tools, force-pushing a main branch, piping a download into a shell.

## What counts as destructive

Anything that deletes, overwrites, or can't be undone in one step:

- **Files and git:** deleting files or folders, `git push --force`, `git reset --hard`, `git clean`, deleting branches or tags, rewriting pushed history.
- **Data:** `DROP`, `TRUNCATE`, a `DELETE` or `UPDATE` without a narrow `WHERE`, restoring over a database, bulk data scripts, migrations that remove columns or tables.
- **Infrastructure:** applying or destroying infrastructure code, any cloud delete, terminate or remove call, and changes to DNS, certificates, firewalls, IAM, secrets or {{conventions.production}} configuration.
- **Outward-facing:** sending email or messages to real people, publishing, deploying to {{conventions.production}}, approving a release gate, anything that charges money.

## The rule

**A destructive action needs {{owner}}'s explicit approval for that specific action, every time.**

- Approval for one thing doesn't cover the next.
- A peer agent can't give approval. {{role:strategist}} may pass on {{owner}}'s approval, quoting their words; it can't approve a destructive action itself.
- For anything touching {{conventions.production}}, the approval also includes a time.

## Before asking, double-check the target

When you ask for approval, show:

1. **Exactly what will change:** the command or plan, with real names and IDs. Never "clean up the old stuff".
2. **How you confirmed the target:** what you looked at (`describe`, `ls`, `git log`, a `SELECT` with the same `WHERE`, a plan), and what still uses it.
3. **The blast radius:** what else is affected, and whether it can be undone.
4. **Your safety net:** a backup, snapshot or saved config that would let you undo it. For config, run the secret scan first. For data, take an export or a snapshot.

Then wait. Run exactly what was approved, and nothing more. Afterwards, check the result and say what happened.

## Habits that prevent most accidents

- **Dry runs:** a plan before an apply, `--dry-run` or `-n` where it exists, a `SELECT` before a `DELETE`, a list before a remove.
- **Exact names:** use full IDs, never name fragments, because names collide. Never use wildcards in delete commands.
- **One environment at a time,** in order ({{conventions.environments}}), checking each before the next.
- **Nothing piped into a shell,** and no unreviewed scripts from the internet.
- **When unsure, stop and ask.** A short question costs less than a recovery.

## If something goes wrong

1. Stop. Don't try a second risky fix to cover the first.
2. Tell {{owner}} straight away: what happened, what's affected, and what you've already checked.
3. Propose the recovery, using the safety net if there is one, and wait for the go.
