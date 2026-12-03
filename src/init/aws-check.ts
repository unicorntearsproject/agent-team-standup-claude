/**
 * Checks whether the AWS-hosted board can be offered: the AWS CLI works with the chosen
 * profile, and the caller has the IAM actions the board module needs. Read-only calls only
 * (`sts get-caller-identity`, `iam simulate-principal-policy`). When permissions can't be
 * simulated (for example the caller may not call the simulator), the check says so and lets
 * the person decide rather than guessing.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PACKAGE_ROOT } from '../paths.ts';

export interface AwsCheck {
  ok: boolean;
  account?: string;
  arn?: string;
  missing: string[];
  notes: string[];
}

export type AwsRunner = (args: string[]) => { code: number; stdout: string; stderr: string };

export const spawnAws: AwsRunner = (args) => {
  const result = spawnSync('aws', args, { encoding: 'utf8', timeout: 60_000 });
  if (result.error) return { code: 127, stdout: '', stderr: result.error.message };
  return { code: result.status ?? 1, stdout: result.stdout, stderr: result.stderr };
};

/** The IAM actions the board module needs, from the module's own list. */
export function requiredActions(): string[] {
  return JSON.parse(
    readFileSync(join(PACKAGE_ROOT, 'modules', 'inflight-board', 'iam-actions.json'), 'utf8'),
  );
}

/** An assumed-role session ARN → the role ARN the simulator accepts. */
export function principalArn(arn: string): string {
  const match = /^arn:(aws[a-z-]*):sts::(\d+):assumed-role\/([^/]+)\/.+$/.exec(arn);
  return match ? `arn:${match[1]}:iam::${match[2]}:role/${match[3]}` : arn;
}

export function checkAws(profile: string, region: string, run: AwsRunner = spawnAws): AwsCheck {
  const common = ['--profile', profile, '--region', region, '--output', 'json'];
  const identity = run(['sts', 'get-caller-identity', ...common]);
  if (identity.code !== 0) {
    const reason =
      identity.code === 127
        ? 'the AWS CLI is not installed'
        : identity.stderr.trim().split('\n').pop();
    return { ok: false, missing: [], notes: [`AWS CLI check failed: ${reason}`] };
  }
  const { Account, Arn } = JSON.parse(identity.stdout) as { Account: string; Arn: string };
  const actions = requiredActions();
  const missing: string[] = [];
  const notes: string[] = [];
  for (let start = 0; start < actions.length; start += 20) {
    const batch = actions.slice(start, start + 20);
    const result = run([
      'iam',
      'simulate-principal-policy',
      '--policy-source-arn',
      principalArn(Arn),
      '--action-names',
      ...batch,
      ...common,
    ]);
    if (result.code !== 0) {
      notes.push(
        'could not simulate IAM permissions (the caller may lack iam:SimulatePrincipalPolicy); not verified',
      );
      return { ok: true, account: Account, arn: Arn, missing, notes };
    }
    const results = (
      JSON.parse(result.stdout) as {
        EvaluationResults: { EvalActionName: string; EvalDecision: string }[];
      }
    ).EvaluationResults;
    for (const item of results)
      if (item.EvalDecision !== 'allowed') missing.push(item.EvalActionName);
  }
  return { ok: missing.length === 0, account: Account, arn: Arn, missing, notes };
}
