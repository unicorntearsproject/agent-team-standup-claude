# Rules: documentation

Docs are part of the change. Code, tests and docs go in the same commit.

## Truth first

- **Docs describe what is true now.** When you change behavior, update every page that describes it, in the same commit.
- **Write only what you've verified** in the code, the config, or the live system (read-only). If you can't verify something, say so on the page ("not verified").
- **Say where something applies:** which branch, environment or date ("on `{{conventions.dev_branch}}` since 2026-03-12"; "staging only").

## Organization

- **One home per topic.** Every fact lives on one page. Other pages link to it rather than repeating it.
- **Indexes:** `{{conventions.docs_root}}/README.md` is the master index, with every page on one line. Each section has its own `README.md` index. A new page gets a line in its section index and in the master index. A removed page comes out of both, and links to it are fixed.
- **Reports and audits are dated and frozen,** never edited afterwards.
- **File names:** lowercase with hyphens (`email-and-opt-in.md`).

## Format

- **"At a glance":** 3–5 bullets at the top of long pages.
- **Style:** short sentences and plain words. Write for the reader of that section: a user page speaks to users, not developers. Use tables for comparisons and inventories, numbered lists for procedures, and code blocks for commands.
- **A "Related" section** at the end links the neighboring pages.
- **No secrets, ever,** in any form, including in examples. Use obvious placeholders (`<your-key>`).

## Cross-links

- **Link instead of repeating,** with relative Markdown links and section anchors.
- **Link code by path,** and bugs by number.
- **Check links when moving or renaming a page.** A broken link is a doc bug.

## The bug log

There is one bug list: `{{conventions.bug_log}}`, on `{{conventions.dev_branch}}`. A bug has a number (`{{conventions.bug_prefix}}1`, `{{conventions.bug_prefix}}2`, …) only once its entry is there and pushed.

- **Never number a bug anywhere else:** not on an unpushed branch, not in the wiki, not in a tracker or chat. Other pages cite the number from the log. Until a bug has one, call it "not yet numbered".
- **Take the next number from the shared log, and share it at once.** Pull first. Commit the entry by itself and push it straight away, without waiting for the fix. If the push is refused because someone else took that number, pull, take the next free one, and say what you renumbered.
- **Each entry has:** a number, a severity, what happened, where, how it was found, and a status.
- **The status starts with exactly one of five words,** in bold:
  - **Open:** nobody has it.
  - **Claimed:** someone has taken it, but work hasn't started.
  - **In progress:** someone is working on it, or the fix exists but isn't in {{conventions.production}} yet. Add `Where: local.`, `Where: <environment>.` to say how far the fix has got.
  - **Fixed:** the fix is in {{conventions.production}}. Say since when.
  - **Closed:** it ended without a fix: not a bug, by design, accepted, or a duplicate. Say why and who decided.
- **A bug is in progress until its fix is in {{conventions.production}}.** Nobody reports it as done before then.
- **Say who has it:** a Claimed or In progress entry names the person and a date ("Who: alex, since 2026-11-30"). Pull and check that nobody else has it before you claim it. Mark only your own bugs.
- **Faults found while building a fix come in three kinds:**
  - In your own new code, found and fixed before it was pushed: not a bug, no entry.
  - Already live, and fixed by your work: one entry for the lot when the work is pushed, listing each fault.
  - Already live, found and left unfixed: one entry each, at the latest when the work is pushed.
- **A bug found while working on another bug** says so in "how it was found": `Found from: {{conventions.bug_prefix}}<n>.`

## The change log

Add a short, dated entry for each meaningful change, in plain language for {{owner}}.
{{#if hub}}

## The hub

Writing in the hub's wiki has its own conventions:

- Page names include `.md` in `wiki_write` (`product/projects.md`).
- Links use full paths: `[[topic/page]]`.
- `raw/` is write-once. Ingest updated sources with `auto_version: true`, and put the source commit or date in the description.
- Record every structural hub change (restructures, imports, upgrades) in `HUB-LOG.md` at the hub's root.
{{/if}}
