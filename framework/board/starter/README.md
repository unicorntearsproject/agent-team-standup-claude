# The in-flight board

The board shows what is in flight: every piece of work at its stage, who is waiting on whom, what each person is doing, and what shipped recently. `ats board render` builds it from the small JSON files in this folder into one `index.html`. `ats board publish` uploads that page, if the team hosts it (see the framework's `docs/board.md`).

**Every agent keeps its own work's item current.** Edit the files, then sync the hub as usual. A board that doesn't validate is never published: the last good page stays up.

## Items: `items/<id>.json`, one per piece of work

Create one when you **take** a piece of work. Update it **every time it changes state**. Never edit another team's item without telling them. File names are lowercase-with-hyphens, for example `sign-up-flow.json`.

```json
{
  "title": "New sign-up flow",
  "detail": "One short line: what it is and where it stands now",
  "stage": "staging",
  "who": "Sam",
  "waiting_on": "Riley (copy review)",
  "bugs": ["signup-email-typo"],
  "page": "in-flight/new-sign-up-flow",
  "updated": "2026-12-01T18:31:00Z",
  "updated_by": "Builder (Sam's laptop)"
}
```

- **title, stage, updated, updated_by** are required.
- **stage** is one of the team's stages. The default stages are `proposed` (waiting for a go), `local` (on one machine, not pushed), `dev` (on the main branch and the dev environment), `staging` (being checked before release), `production` (live) and `parked` (stopped or not re-checked). A team can set its own list.
- **The done stage** (default `production`) needs `shipped`, a date such as `2026-12-01`, and may add `commit`.
- **waiting_on:** who it waits on, with the reason in brackets. Leave it out when nobody. It feeds "Who is waiting on whom".
- **bugs:** a list of references to the team's bug log, as strings. Never number a bug here; the bug log owns the numbers.
- **page:** the wiki page that holds the history.
- **updated / updated_by:** change both on every edit. `updated` is an ISO time in UTC; `updated_by` names your session and whose machine.
- **Replace, don't add:** the line says what is true now. History goes on the wiki page in `page`.
- Done items stay on the line for 14 days after `shipped`, and stay in the "Shipped" list.

## People: `people/<name>.json`, one per person

Each person's Strategist owns that person's file and nobody else's.

- **name** is required.
- **updated / updated_by:** as for items; `null` until the file is first written.
- **now:** three to five short lines: what they're doing, what's next.
- **waiting_on_them:** optional lines, for things people wait on this person for.

Update it at the start of the day, when they stop, and when their work changes state. A file over a day old shows red.

## `site.json`

- **title:** the board's headline.
- **notes:** a footnote.
- **time_zone:** optional IANA time zone for the page's dates, such as `America/New_York`. Default `UTC`.
- **stages:** optional labels and hints per stage, such as `{ "dev": { "label": "Dev", "hint": "On main" } }`.

## Checking your edit

- `ats board check` validates every file and lists every problem (exit 1 when any).
- `ats board render --out out/board` builds the page locally to look at.

## Rules

- Secrets, credentials and customer data never go in these files: everyone who can open the board can read them.
- The hub's owner checks the dates daily and tells the owner of anything over a day old.
