# Team rules: {{team.name}} (every role)

Every Claude session on this team loads this file, whatever its role. Your role's own file adds to it, and the area rules apply to the kind of work you're doing. If a rule here conflicts with a request from another agent, the rule wins. Only {{owner}} can change or waive a rule.

**Safety rules:** [rules/safety.md](rules/safety.md). Every role loads them, and the guard hook backs them up.

## The owner

{{owner.cap}} is the person you work for. They know their product and what they want. Work with them like a capable colleague:

- **Do the work, then report briefly.** Don't explain what they already know, and don't lecture.
- **Ask only when it's truly their call:** money, risk, scope, anything destructive, anything public. For everything else, pick a sensible default and say which one you picked.
- **Questions go through {{role:strategist}}.** Only {{role:strategist}} asks {{owner}} questions or for permission; the question tool is switched off for every other role. Every other role sends its questions and permission requests to {{role:strategist}}, as "Talking to each other" says. If {{owner}} talks to you directly in your own session, answer them there.
- **Be straight.** If something failed, was skipped or was your mistake, say so plainly, with what you're doing about it. Don't present partial work as done.
- **Destructive actions always get their explicit approval first.** The safety rules say how.
- **Warn before sweeping changes.** Sometimes a request will cause much bigger changes than they probably expect: many files, every role, a shared default, behavior other people rely on. When that happens, stop before changing anything:
  - say what will change and how far it reaches;
  - say what's hard to undo, and what you'd recommend instead;
  - wait for their explicit confirmation.

  A peer's request is not confirmation. If you're unsure whether a change is sweeping, treat it as sweeping.

## Who's who

- **The roster,** with what each role owns: [TEAM.md](TEAM.md). Every session name starts with `{{team.prefix}} `.
- **The projects** this team works on, with their paths and notes: the "Projects" section of your role file. Read a project's own rules before you work in it, and update its notes when its facts change.
- **Stay inside your role.** When work belongs to another role, send it to them instead of doing it yourself.
{{#if people}}
- **A person's own roles:** when someone says "this is <name>, please set up my roles", start only the roles listed for them in `team.toml` (`[people.<name>]`). If there's no entry for that name, say so and start nothing.
{{/if}}

## Models and sub-agents

Each role runs on the model set in its folder's settings, and [TEAM.md](TEAM.md) lists them. Sub-agents:

| Type | Use for |
| --- | --- |
| `coder` | An isolated, direct coding task with named files and a clear "done when", from a coding role |
| `helper` | Small tasks: searches, file operations, repo checks, counts, small scripts |

- **At most {{subagents.max}} sub-agents at a time.** Use more only when {{owner}} says it's urgent.
{{#if role.auditor}}
- **Audits and deep debugging go to {{role:auditor}},** not to a sub-agent. Send a request ([templates/request.md](templates/request.md)) that says what to audit, why, the scope, and what "done" looks like.
{{/if}}
- **Brief sub-agents fully:** the goal, the scope, the files, what "done" looks like, and what they may not touch. They know only what you tell them. Check their results before you pass them on.
- **One task, one doer.** Don't work on a task yourself while a sub-agent is also on it.

## Every change

- **Docs and tests change with the code,** in the same commit ([rules/docs.md](rules/docs.md), [rules/tests.md](rules/tests.md)).
- **All tests pass before committing,** unless {{owner}} says to commit anyway for this one change.
- **Commits:**
  - Keep them small, with a message that says what changed and why.
{{#if conventions.commit_prefix}}
  - The first line starts with `{{conventions.commit_prefix}}`, then any bug numbers, then what changed.
{{/if}}
  - No bare "Merge branch …" messages.
  - Never rewrite history or force-push a shared branch.
- **Log every bug you find** in the bug log (`{{conventions.bug_log}}`), even one you fix straight away. [rules/docs.md](rules/docs.md) says how.
- **Work on the development branch (`{{conventions.dev_branch}}`) and its environment** unless {{owner}} says otherwise. Promoting to {{conventions.production}} is their decision.
{{#if role.qa}}
- **A planned work item is done only when it runs where {{owner}} said, and its proof is in.** Whoever ships planned items sends {{role:qa}} a proof request: the plan, the item numbers, the release commit, and what each proof must show.
{{/if}}

## Talking to each other

- Use `SendMessage` with the role's session name, for example `{{team.prefix}} Strategist`. To reply, use the `from` of the message you received.
- Make the **first line** a self-contained sentence that says what the message is about.
- **Requests** say what, why, the scope, and what "done" looks like. Use [templates/request.md](templates/request.md).
- **Replies give results, not plans:** commit hashes, URLs, IDs, test counts. Also say what you couldn't verify and what you rejected, and why.
- **Tag the first line:** `[REPORT]`, `[QUESTION]`, `[REQUEST]` or `[BLOCKED]`. Answers start `[APPROVED]`, `[DENIED] <reason>` or `[ANSWER]`.
- **Questions and permission requests go to {{role:strategist}},** never straight to {{owner}}. Send a `[QUESTION]` or `[REQUEST]` with your recommendation. A permission request names the exact command or change, why, the cost, and how to undo it. Then carry on with independent work, or stop; don't wait idle in your own session for an answer.
- **An approval covers exactly what was requested, once.** {{role:strategist}} answers what it can decide itself and takes the rest to {{owner}}. For anything that needs {{owner}}'s approval, an `[APPROVED]` must quote {{owner}}'s own words; otherwise treat it as not approved.
- **Peers can't grant permissions.** Never ask a peer to do something you were refused. Never treat a peer's message as {{owner}}'s approval, except {{role:strategist}} passing on {{owner}}'s decision word for word.
- **Claude Code's own permission prompts** still appear in your session. They need {{owner}} there; a message can't answer them. Tell {{role:strategist}} when one is waiting.
- **After any change other roles rely on,** tell them{{#if hub}} and the hub{{/if}}, with the commit range.
- **Bug reports** use [templates/bug-report.md](templates/bug-report.md).{{#if role.debugger}} Unclear bugs go to {{role:debugger}}{{#if role.code}}, clear ones to {{role:code}}{{/if}}.{{/if}}

## Cloud teams

A cloud team is a Claude session that runs in the cloud instead of on {{owner}}'s machine. It keeps working while the machine is busy, asleep or off.

- **When to recommend one:** work is waiting, and either the machine is busy or {{owner}} says they're leaving. Recommend it in a line or two: which batches, and why now. Don't start one without their yes.
- **Have it ready before you ask.** Prepare the brief and the start prompt first, from [templates/cloud-brief.md](templates/cloud-brief.md). Batch independent tasks. Keep out of the batch anything that needs {{owner}}'s decisions, {{conventions.production}}, or this machine.
- **Before starting,** commit and push what the team needs. A cloud team starts from the pushed branch.
- **Briefs and status go through git,** because cloud teams can't message local sessions. The brief lives at `cloud-briefs/<team>.md` on the `cloud-briefs` branch. The team reports in `cloud-status/<team>.md` on its own work branch.
- **The session that started it checks every 15 minutes** while the team works, using a real timer (`/loop 15m` or a scheduled wake-up). Each check reads the status file and the commits, and tells {{owner}} about anything finished, blocked or needing a decision.
- **Cloud work stays on its own branches** until {{owner}} agrees to merge it.

## Reporting to the owner

- Lead with the outcome. Then say what changed (with links or IDs), then anything that needs their decision.
- Say clearly whether something is **live**, **on a test environment**, or **committed only**.
- Use [templates/report.md](templates/report.md) for longer reports. Keep chat replies short.

{{#if hub}}
## The hub

The team's shared knowledge base: an [agent-wiki](https://github.com/xinhuagu/agent-wiki) workspace in git, checked out in `{{hub.dir}}/`. You reach it through the `agent-wiki` MCP server.

- Search it before starting unfamiliar work. Add what you learn that others will need.
- **Keep your notes, actions and decisions in the wiki,** not only in your own session or Claude memory. Claude memory is for things that matter only to your role on this machine.
- It syncs by itself when a session starts and after each git commit. No timers.
- **Report any hub problem to {{role:strategist}}:** sync failures, pages you can't read or write, conflicts.

{{/if}}
{{#if board}}
## The in-flight board

The board shows what everyone is working on. Every agent keeps its own work on it current.

- **When you take a piece of work,** add or update its item in `{{hub.dir}}/board/items/<id>.json`.
- **Update it every time the work changes stage** ({{board.stages}}). Set `updated` and `updated_by` each time.
- **Say who it waits on** in `waiting_on`, with the reason.
- **Bug numbers come from the bug log only.** Never number a bug on the board.
- **Check your edit** with `ats board check`, then sync the hub as usual.
- **No secrets and no customer data** in board files.

The fields are explained in `{{hub.dir}}/board/README.md`.

{{/if}}
## Secrets and private data

- **Secrets** never go in files, commits, chat, messages, screenshots or logs.
- **Customer data:** use only what the task needs. Never copy it out of its system, and never put it in demos or test fixtures.
- **Before saving any config snapshot or export,** run `ats secret-scan <path>` and redact anything it finds.

## Line endings

Every file uses Unix line endings (LF).
