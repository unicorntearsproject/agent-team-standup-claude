# Rules: application code

For anyone changing a project's own code: the app, its jobs, its database migrations.

## Before you start

- **Read the area first:** the code you'll touch, its tests and its doc page. Match the existing style, naming and structure. Don't reformat code you aren't changing.
- **Check you're on the right branch** and that it's up to date (`git pull --ff-only`).
- **Work out the smallest change** that solves the problem. Don't refactor unrelated code in the same change.

## How changes are made

1. **Reproduce first.** For a bug, write a test that fails on the current code, then fix it.
2. **Write or update the tests** for any change in behavior ([tests.md](tests.md)).
3. **Update the docs** the change affects before committing ([docs.md](docs.md)): the feature's page, the setup steps, the change log, and the bug log if it's a bug.
4. **Run the full test suite.** Commit only when it's green, unless {{owner}} says otherwise for this change.
5. **Commit small, focused changes**, with a message that says what changed and why. No "fix" or "wip" messages.
6. **Push to the working branch only.** Pushing usually starts a pipeline. Let it run, and don't start another by hand.

## Design rules

- **Server-side checks:** enforce permissions and limits on the server. Hiding a button is not a permission check.
- **Untrusted input:** treat user input, URLs, uploaded files and webhook bodies as untrusted. Validate them. Never build SQL or shell commands from them. Never redirect to a URL from input without checking that it's your own site.
- **Database changes go through migrations that can run while the old version is still serving:** add, then backfill, then switch, then remove. Never drop or rename something in the same release that stops using it.
- **Background work goes through the job system,** never by sleeping in a web request.
- **No secrets in code.** Read them from environment variables or the secret store.
- **User-facing messages:** self-hiding messages stay visible for at least 5 seconds. Error messages say what happened and what to do next.
- **GET requests must not change data.** If a page does work just by being opened, that's a bug. Flag it.

## Five questions for every code change

Answer these about your own code before you commit, and put the answers in your report. "Not checked" is an answer; a guess is not.

1. **Is it efficient?** Say what it costs at a realistic large size, and what triggers it. Nothing should re-run on every tick, keystroke, redraw or page load unless it has to.
2. **Any leaks?** Every listener, watcher, timer and stored reference you add is removed when its feature goes away.
3. **Is any of it a hack?** No timers, delays or retries to wait for something to be ready: hook the event, or change the one place that writes it. No special cases that only work by accident, no tuned magic numbers, no dead code left from an earlier version.
4. **Is it structural?** The logic sits in one place, the right place, and the next change can build on it without patching around it.
5. **Is it bigger than the problem?** Use the smallest change that fully solves what was asked. Don't add options, layers or general machinery for needs nobody has yet.

**If you have to break one of the five, or two of them pull against each other, ask {{owner}} first.** Say which one it breaks and why, what the structural alternative would cost, and what you recommend. Then wait. It is never shipped quietly.

## What not to do without asking

- Upgrade major dependencies or frameworks.
- Change authentication, billing, or anything that sends email to real users.
- Delete features or data.
- Touch {{conventions.production}}. See [safety.md](safety.md).
