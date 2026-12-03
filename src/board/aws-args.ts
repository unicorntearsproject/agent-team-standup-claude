/**
 * Checks values that end up as `aws` CLI arguments. They never pass through a shell, but a
 * value starting with `-` could still be read as an option, and a malformed bucket or prefix
 * would publish somewhere unexpected; so each value must match a strict pattern.
 */
import { UsageError } from '../errors.ts';

export const PATTERNS = {
  bucket: /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/,
  prefix: /^[A-Za-z0-9_][A-Za-z0-9._-]*(?:\/[A-Za-z0-9_][A-Za-z0-9._-]*)*$/,
  profile: /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$/,
  region: /^[a-z]{2}(?:-[a-z]+)+-\d{1,2}$/,
  distribution: /^[A-Z0-9]{8,20}$/,
  ecsName: /^(?:arn:aws[a-z-]*:ecs:[a-z0-9-]+:\d{12}:[a-z-]+\/)?[A-Za-z0-9][A-Za-z0-9_/-]{0,254}$/,
  container: /^[A-Za-z0-9][A-Za-z0-9_-]{0,254}$/,
} as const;

/** Throws `UsageError` unless `value` matches the pattern for `kind`. */
export function checkValue(kind: keyof typeof PATTERNS, value: string): string {
  if (!PATTERNS[kind].test(value))
    throw new UsageError(`invalid ${kind}: ${JSON.stringify(value)}`);
  return value;
}

/** Where to call AWS: both optional, so CI with ambient credentials works too. */
export interface AwsTarget {
  profile?: string | undefined;
  region?: string | undefined;
}

/** The `--profile`/`--region` arguments for `target`, checked. */
export function awsGlobals(target: AwsTarget): string[] {
  const args: string[] = [];
  if (target.profile !== undefined) args.push('--profile', checkValue('profile', target.profile));
  if (target.region !== undefined) args.push('--region', checkValue('region', target.region));
  return args;
}
