# Rules: tests

- **Every change in behavior comes with tests** in the same commit. A bug fix comes with a test that fails before the fix and passes after. Check both.
- **The full suite passes before every commit.** If a test fails, fix the cause. Never skip, delete or weaken a test to get green. The only exception is when {{owner}} explicitly says to commit with a known failure. Then name the failing test in the commit message and in the bug log.
- **Test what the user sees:** pages and responses, permissions for each kind of user, emails sent or not sent, data written. Prefer integration tests for user-facing behavior, and unit tests for tricky logic.
- **Never touch real services.** Stub them (email, payments, cloud APIs). Tests must pass with no network and no cloud credentials.
- **Never use real customer data.** Use factories or fixtures with obviously fake data (`example.com` addresses).
- **Keep tests fast and independent:** no dependence on order, no sleeping, and frozen time where dates matter.
- **Name tests as sentences about behavior** ("an owner cannot delete another owner's project"). The name is the documentation.
- **Flaky tests are bugs.** Log them and fix them. Don't retry until green.
- **Browser and end-to-end tests:**
  - Run them against a test environment, never {{conventions.production}}, unless {{owner}} asks for a read-only check.
  - Follow only plain links unless the test is about an action. Some pages do work just by being opened, so check before you automate one.
  - Never use real people's email addresses.
  - For anything that fails, record the URL, the time, your IP, the steps, what you expected and what happened, and a screenshot.
