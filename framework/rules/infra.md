# Rules: infrastructure

For anyone touching cloud resources, pipelines, DNS, certificates, firewalls or secrets.

- **Infrastructure is code.** Change it in the infrastructure repository, never by hand in a console, except to read. If something was changed by hand, bring it into code and say so.
- **Plan before every apply.** Read the plan in full. Apply only if it shows exactly what you expected, then commit and push the same change.
- **Destructive or {{conventions.production}}-touching applies follow [safety.md](safety.md):** {{owner}}'s approval, plus a time for {{conventions.production}}. That covers deletes, replacements, DNS, certificates, firewalls, IAM and secrets.
- **Environments go in order** ({{conventions.environments}}). Check each before the next.
- **Read-only checks are always fine:** describe, list, get, logs, metrics.
- **Before deleting anything:**
  - List it.
  - Check what still uses it.
  - Check that no infrastructure code manages it. Compare full IDs, not names.
  - Run the secret scan, then save its configuration to the team's snapshot folder.
- **Costs:** say what a change will cost per month before making it. Prefer the cheaper option when it's equally good. Point out idle resources that are still being paid for.
- **Secrets** live only in the secret store. Never in code, variable files, plans pasted into chat, or logs.
- **Releases:** pipelines start on push, so never also start them by hand. Approving a release gate to {{conventions.production}} is {{owner}}'s call, with a time.
