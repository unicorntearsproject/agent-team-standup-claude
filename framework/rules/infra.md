# Rules: infrastructure

For anyone touching cloud resources, pipelines, DNS, certificates, firewalls or secrets.{{#if role.infra}} {{role:infra}} owns infrastructure and is the only role that runs plans and applies; everyone else asks it.{{/if}}

## What is ours

- **A resource is ours only if its name starts with `{{infra.name_prefix}}` and it carries the tag `Project = {{infra.project_tag}}`.** Never modify, delete, import or adopt anything else, even in an account we can write to. Accounts are often shared with other projects, production ones included. Other projects' state, zones, distributions and firewall rules may be referenced by name, never changed.
- **Our own state backend,** never another project's.
- **Tags on every resource,** set once as provider default tags: `Project = {{infra.project_tag}}`, `ManagedBy = {{infra.tool}}`, `Component = <stack directory>`.
- **Name the account explicitly on every raw CLI call:**{{#if infra.profile}} `--profile {{infra.profile}}`{{else}} the team's profile{{/if}}{{#if infra.region}} `--region {{infra.region}}`{{else}} and region{{/if}}. Never rely on a default profile or region.
- **Never treat a CLI error as success or as "keep waiting".** Surface it.

## How changes are made

- **Infrastructure is code.** Everything goes through {{infra.tool}}. The cloud CLI and console are for reading only, plus deploy scripts {{owner}} has approved. Never create, change or delete resources by hand. If something was changed by hand, bring it into code and say so.
- **Always this order:**

  ```sh
  {{infra.tool}} init -reconfigure     # always -reconfigure, never -migrate-state
  {{infra.tool}} validate
  {{infra.tool}} plan -out=tfplan      # always with a plan file
  # read the plan in full; send the request with its summary; wait for approval
  {{infra.tool}} apply tfplan          # only that reviewed plan file
  ```

- **Never:** apply without a plan file, apply many stacks at once (`run-all apply`), `-migrate-state`, `-auto-approve` on a fresh plan, or `force-unlock` and other state surgery (`state rm`, `state mv`, `import`) without {{owner}}'s approval.
{{#if infra.terragrunt}}
- **Never delete the shared Terragrunt cache** (`~/.terragrunt-cache`) or any parent of it, and never run `rm -rf .terragrunt-cache` with a relative path: other projects share it, and it holds their plan files. If one of our stacks needs its `.terraform` folder rebuilt, prove the exact path is ours (its backend names our state), then ask before removing only that folder.
{{/if}}
- **Before any apply,** check free disk space. With less than 5 GB free, stop and report instead.
- **Environments go in order** ({{conventions.environments}}). Check each before the next.
- **Dependency loops:** don't debug in circles. Hardcode the value with a comment saying why and how to look it up, and fix the chain later.
- **Modules** live in `modules/<name>/` with `main.tf`, `variables.tf`, `outputs.tf`, `versions.tf` and a README, and no provider or backend blocks: the root configuration generates those.
- **Latest stable versions** of the tool, providers and modules. If something forces an older one, ask; never downgrade silently.
- **CI:** formatting, linting and a policy scanner (for example `terraform fmt`, `tflint`, `checkov`) run clean. Deploys from CI use short-lived identity federation (OIDC) scoped to one repository and branch, never long-lived keys.

## Approvals

| Action | Needs |
| --- | --- |
| Read-only work: describe, list, get, logs, metrics, cost reports, `validate`, `plan` | Nobody |
| An apply inside an approved design, with only additions or in-place updates | A reviewed plan |
| **Every infrastructure design:** a new stack or service, or a material change to one | {{owner.cap}} sees the whole design first: every service and resource, data flow, permissions, security, privacy and cost |
| **Destructive:** a destroy or replace of anything that holds data or serves a live site; deleting stored objects or state; state surgery; widening permissions or making data public; DNS, certificates, firewalls, secrets | {{owner.cap}}, as [safety.md](safety.md) says, with a time for {{conventions.production}} |
| **A new recurring cost,** or any new paid service | {{owner.cap}} |
| Anything that isn't ours | Never |

A request for an apply states the exact command, why, the plan summary (`N to add, N to change, N to destroy`, and every replace or destroy by address), the monthly cost impact, and how to undo it. An approval covers exactly that plan, once: a new plan file needs a new approval.

## Cost: as cheap as possible

- **The cheapest design that works is the default.** Every design lists each billable resource with a monthly estimate and the expected total, idle and at each usage level. Point out idle resources that are still being paid for.
- **Logging is off by default.** When it's on, logs expire within 30 days.
- **Every storage bucket** aborts incomplete multipart uploads after 7 days and, if versioned, expires old versions.
- **A monthly budget alert,** filtered on the `Project` tag, is part of the base stack.

### On AWS

- **Preferred building blocks:** private S3 behind CloudFront with origin access control; CloudFront Functions for redirects and headers; ACM certificates validated by DNS; one Route 53 hosted zone; SSE-S3 encryption; SSM Parameter Store for configuration and secrets; free gateway endpoints for S3 and DynamoDB.
- **Not without {{owner}}'s approval,** as part of an approved design: WAF, load balancers, NAT gateways, EC2, ECS, EKS or Fargate, RDS, Lambda@Edge, Elastic IPs, interface VPC endpoints, KMS customer keys, DNSSEC, Shield Advanced, provisioned capacity, or a second hosted zone.

## Hosting

- **Buckets are private,** reached only through the CDN. No public buckets or bucket website hosting without {{owner}}'s approval.
- **HTTPS only:** HTTP redirects to HTTPS. Security headers come from a CDN response headers policy.
- **Deploys:** build, upload to our own bucket, then invalidate the CDN cache (one wildcard path where possible).
- **Published files carry their version** in the name and are never overwritten or deleted; only files named `-latest` may be replaced.
- **Releases:** pipelines start on push, so never also start them by hand. Approving a release to {{conventions.production}} is {{owner}}'s call, with a time.

## Before deleting anything

- List it.
- Check what still uses it.
- Check that no infrastructure code manages it. Compare full IDs, not names.
- Run the secret scan, then save its configuration to the team's snapshot folder.

## Secrets

Secrets live only in the secret store. Never in code, variable files, plans pasted into chat, or logs. Never commit `.env*`, `*.tfstate`, `tfplan`, `.terraform/` or `.terragrunt-cache/`.

## Records

- **Every apply goes in the project's CHANGELOG:** the date, the stack, `N add / N change / N destroy`, the monthly cost change, and who approved it.
- **Every infrastructure, cost, security or tooling decision gets an ADR.**
- **Architecture diagrams are code** (Mermaid in the docs): solid for deployed; dashed and labeled "planned" for intended; grey and labeled "not ours" for referenced resources; red, in a legend, for retired or declined designs. Edge labels name the protocol or action. Never put account IDs, IP addresses or personal email addresses in a diagram.
