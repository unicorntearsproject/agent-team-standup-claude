# ADR 0005: Host the in-flight board as a static page behind CloudFront with a function allowlist

- **Date:** 2026-12-02
- **Status:** Accepted

## Context

The in-flight board is one generated HTML page. Teams want to open it in a browser without signing in to anything. The page also names people and work in progress, so it should not be public.

Some teams have no AWS account and need no hosting. For those, the board lives in the team's wiki hub. Teams that do host it want:

- the lowest cost;
- nothing to patch;
- nothing reachable from the internet except the page, and that only for their own addresses;
- a publish step that works both from a person's machine and from CI.

Prices checked on 2026-12-02 on the AWS pricing pages:

- **CloudFront:** the always-free tier covers 1 TB out, 10,000,000 requests and 2,000,000 CloudFront Function invocations a month.
- **AWS WAF:** $5 per web ACL and $1 per rule a month, plus $0.60 per million requests, through 2027-01-31. From 2027-02-01, web ACL and rule charges are removed.

## Decision

- **Hosting:** the page is one object in a private S3 bucket. It is served through CloudFront with an origin access control. The bucket policy lets only that distribution read, and only the board's prefix.
- **Access:** a CloudFront Function on viewer request enforces an IPv4 allowlist rendered from `allowed_cidrs`, and answers 403 to everyone else. The same function serves `index.html` for the folder URL. IPv6 is off on the distribution, so every client arrives over IPv4.
- **WAF is optional** (`use_waf`, default false). It is for teams that already pay for it or need its logging and managed rules.
- **Publishing:** `ats board publish` runs `aws s3 cp` and an optional invalidation. CI can use an optional GitHub Actions OIDC role that can only write the page and invalidate the distribution. A board that does not validate is never published.
- **The environments panel** reads ECS (or a file) at publish time, through a pluggable adapter. It does not use a service running in the account.
- The module ships as Terraform with Terragrunt and plain Terraform examples. It lists every billable resource with a cost and every IAM action it needs.

## Consequences

- The default deployment costs about nothing *(estimate)*: storage of one small object and requests inside the free tier.
- The allowlist lives in function code, so changing it needs a Terraform apply. The list is capped at 100 entries to keep the function small.
- An IP allowlist is not authentication. Anyone on an allowed network can read the board. The board's README tells agents never to put secrets or customer data in it.
- Stale flags need a fresh build time, so teams must schedule a daily publish themselves (for example, a CI cron job).
- IPv6-only clients cannot reach the board.

## Alternatives

- **WAF by default.** It does the same allowlisting for about $6 a month *(estimate)* until 2027-01-31. Rejected as the default: it costs more than everything else combined for no gain on a single read-only page. It stays as an option, and the default should be revisited once the 2027-02-01 pricing applies.
- **A CodeBuild job triggered by EventBridge** (on push, on deploy and daily) to build and publish. Rejected: it adds a build project, a log group, two IAM roles and three rules to every account. It also ties the board to one source host. The same publish runs from any CI scheduler or from a person's machine with `ats board publish`.
- **A Fargate (or other container) viewer** that renders live. Rejected: it is billed per hour around the clock (and needs a load balancer to be reachable) for a page that changes a few times a day. It also adds a running service to patch and secure.

## Related

- [The in-flight board](../board.md)
- [The inflight-board module](../../modules/inflight-board/README.md)
- [ADR 0003](0003-one-source-of-truth.md)
