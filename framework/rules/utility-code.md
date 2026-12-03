# Rules: utility code

For scripts and tools that aren't part of a product: build and deploy scripts, data-fix scripts, report generators, recording and demo tools, one-off helpers.

- **Where it lives:** anything run more than once lives in a repository, with a short header comment saying what it does, how to run it, and what it touches. Throwaway work goes in a scratch folder, never in a product repo.
- **Safe by default:**
  - Read-only unless a flag says otherwise (`--apply`).
  - The default run prints what it *would* do.
  - It refuses to run when inputs look wrong, for example an empty target list, or far more rows than expected.
- **Scripts that change data or infrastructure** follow [safety.md](safety.md) like any other destructive action. Writing it as a script doesn't make it safer.
- **Idempotent:** running it twice must not apply anything twice. Check before creating, and skip what's already done.
- **No secrets in scripts or arguments.** Read them from the secret store or the environment at run time, and never echo them.
- **Pin versions** of the tools and libraries the team depends on.
- **Keep it small:** one job per script. If it grows past a page, put a short README next to it.
- **Document it** in the team's docs (what it's for, how to run it), and keep that page current when the script changes.
