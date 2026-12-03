# Cloud team brief template

For a batch of work sent to a cloud team (see "Cloud teams" in the team rules). Prepare it before you recommend the cloud, so it's ready the moment the owner agrees. The brief is a file the cloud team re-reads every 15 minutes, so keep it current: changes to scope or priorities go into the file, not into chat.

Save it as `cloud-briefs/<team>.md` on the `cloud-briefs` branch of the repository the team works in, commit and push it, then start the team with the prompt below.

```
# Cloud brief: <team name>  ·  version <n>, <date and time>

Goal: <what success looks like, for the owner>
Repository and branches: <repo> · start from <branch, pushed> · work on <cloud/<team>-<topic>>
Batch (independent tasks, in priority order):
  1. <task>: <files/area> · done when <check>
  2. ...
Out of scope / don't touch: <production, other branches, secrets, real data, anything destructive>
Approvals: <exactly what the owner approved; anything else waits for them>
Tests: <how to run them in the cloud environment; what must be green before each push>
Status: after each task, push the work branch and update `cloud-status/<team>.md` on it:
  done / in progress / blocked (why) / next, with commit hashes and test counts.
Check-ins: every 15 minutes while working, fetch the `cloud-briefs` branch and re-read this file.
  After finishing or getting stuck, check 3 more times, 15 minutes apart, then stop.
Stop when: the batch is done, or the brief says stop, or 3 quiet check-ins pass after coming to rest.
Initiated by: <role session name> for <owner>
```

## The prompt to start the team

```
You are a cloud team working for <owner> on <project>. Your brief is the file cloud-briefs/<team>.md on the
cloud-briefs branch: fetch that branch and read it now, then do the batch in order. Every 15 minutes, fetch
it again and follow any changes (the version line tells you it changed). Report only through the status file
and pushed commits on your work branch: you cannot message other sessions. Follow the team rules in
CLAUDE.md and the safety rules; never touch production or anything the brief puts out of scope. When the
batch is done or you are blocked, update the status file, then check the brief 3 more times, 15 minutes apart,
before stopping.
```
