# The in-flight board

- **Owner:** Unicorn Tears Project
- **Status:** Maintained
- **Last updated:** 2026-12-02

The in-flight board is one web page that shows a team's work at a glance:

- every piece of work at its stage, in lanes;
- who is waiting on whom, and why;
- what each person is doing now, with a red flag when their entry is over a day old;
- what shipped recently;
- what is parked;
- optionally, which commit each environment runs.

Agents keep it current by editing small JSON files in the team's hub. `ats board` checks them, builds the page and, if the team hosts it on AWS, publishes it.

## The files

A board folder holds `site.json`, `items/` and `people/`. `ats init` copies a starter from [framework/board/starter/](../framework/board/starter/). Its README is the field reference that agents read: [framework/board/starter/README.md](../framework/board/starter/README.md). In short:

| File | Required fields | Optional fields |
| --- | --- | --- |
| `items/<id>.json`, one per piece of work | `title`, `stage`, `updated`, `updated_by` | `detail`, `who`, `waiting_on`, `bugs`, `page`, `shipped`, `commit` |
| `people/<name>.json`, one per person | `name` | `updated`, `updated_by`, `now`, `waiting_on_them` |
| `site.json` | none | `title`, `notes`, `time_zone`, `stages` (labels and hints) |

- File names are lowercase-with-hyphens `.json`. Dotfiles are ignored.
- `updated` and `shipped` are ISO 8601 dates or times.
- `bugs` is a list of strings. The board assumes no numbering scheme; the team's bug log owns the numbers.
- `waiting_on` reads `Name (reason)`. It feeds "Who is waiting on whom".

### Stages

The default stages are `proposed`, `local`, `dev`, `staging`, `production` and `parked`. A team can set its own list with `--stages`.

- **The done stage** (default `production`, set with `--done`) needs `shipped` on its items and may carry `commit`. Done items stay in their lane for 14 days after `shipped` and are listed under "Shipped".
- **The parked stage** (default `parked` when listed, set with `--parked`) is shown in its own list, never in the lanes or the waits.
- Every other stage is a lane, in the order given. The first lane is drawn as "not started yet".

Validation reports every problem in every file at once, not just the first.

## Commands

```sh
ats board check   [--board DIR] [--stages a,b,c] [--done STAGE] [--parked STAGE]
ats board render  [--board DIR] [--out DIR] [--envs FILE] [stage options]
ats board publish --bucket B --prefix P [--profile X] [--region R] [--distribution ID] [--dry-run] [render options]
```

- `check` exits 1 and lists every problem when the board does not validate.
- `render` writes `<out>/index.html` (default `out/board`). The page is self-contained: no web fonts, scripts or images from elsewhere.
- `publish` renders, then runs `aws s3 cp` (with `Cache-Control: max-age=60`) and, given `--distribution`, a CloudFront invalidation of `/<prefix>/*`. `--dry-run` prints the commands instead. A board that does not validate is never published, so the last good page stays up. The `aws` CLI is run with an argument list, never through a shell.

## The environments panel

The "what runs where" panel is pluggable and hidden when nothing is configured. `--envs FILE` takes either:

- **envs data**, for the `file` adapter: `{ "production": { "commit": "abc1234", "since": "2026-12-01" } }`. Whatever deploys the team's software can write this file. A `note` field shows instead of `since`.
- **an adapter setting**, `{ "adapter": "file", "path": "envs.json" }` or the `ecs` adapter:

```json
{
  "adapter": "ecs",
  "profile": "acme",
  "region": "us-east-1",
  "targets": [
    { "env": "production", "cluster": "acme-production", "service": "web", "container": "app" },
    { "env": "staging", "cluster": "acme-staging", "service": "web" }
  ]
}
```

The `ecs` adapter runs `aws ecs describe-services` for each target, takes the PRIMARY task set's task definition (or the service's), then runs `aws ecs describe-task-definition` and shows the container image's tag and the date the definition was registered. It needs `ecs:DescribeServices` on those services and `ecs:DescribeTaskDefinition`. An environment that cannot be read shows "could not be read"; the rest of the board still renders.

## Hosting: the wiki or AWS

| | Wiki fallback | AWS hosting |
| --- | --- | --- |
| What | Commit the rendered `index.html` (or keep only the JSON files) in the hub, and read the text board on the wiki. | The [inflight-board module](../modules/inflight-board/README.md): private S3, CloudFront, an IP allowlist. |
| Who can see it | Whoever can read the hub. | Only the allowlisted addresses. |
| Setup | None. | One Terraform or Terragrunt apply. |
| Publishing | Sync the hub. | `ats board publish`, from a person's machine or from CI through the optional GitHub OIDC role. |
| Cost | None. | About $0.00 to $0.05 a month *(estimate)*; about $6 a month with WAF until 2027-01-31 *(estimate)*. The module README has the table. |

### Switching on AWS hosting

When you choose AWS hosting, `ats init` checks your AWS access and writes a `[board.aws]` table with your profile and region. It leaves `hosting = "wiki"`, because the bucket doesn't exist until the module is deployed. Until then, `ats doctor` reminds you. After deploying:

1. Copy the bucket name (and the distribution id, if you want invalidations) from the module's outputs into `[board.aws]` in `team.toml`.
2. Set `hosting = "aws"` under `[board]`.
3. Run `yarn ats prepare`.

Why AWS hosting is built this way, and what was rejected: [ADR 0005](adr/0005-in-flight-board-hosting.md).

## Publishing on a schedule

The page's stale flags depend on the build time, so republish at least daily even when nothing changed, and after each deploy if the environments panel is on. A scheduled CI job that runs `ats board publish` is enough; no AWS build service is needed.

## Safety

- Everyone who can open the board can read every field. Secrets, credentials and customer data never go in these files.
- Values reach the page only as text. The embedded JSON escapes every `<`, so no value can close the script block, and the page script never inserts data as HTML.
