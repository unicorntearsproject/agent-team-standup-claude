/**
 * Publishes a rendered board page to S3 (and optionally invalidates CloudFront) with the
 * `aws` CLI. The commands are argument arrays run without a shell; `dryRun` prints them
 * instead. The page is uploaded with a short cache lifetime so a republish shows quickly.
 */
import { log, out } from '../log.ts';
import { type AwsTarget, awsGlobals, checkValue } from './aws-args.ts';
import { formatCommand, type Runner, spawnRunner } from './runner.ts';

/** Cache lifetime of the page in seconds, sent as `Cache-Control: max-age=…`. */
export const PAGE_MAX_AGE_SECONDS = 60;

/** Where and how to publish. `prefix` is the folder in the bucket, without slashes at its ends. */
export interface PublishOptions extends AwsTarget {
  file: string;
  bucket: string;
  prefix: string;
  distribution?: string | undefined;
  dryRun?: boolean;
  runner?: Runner;
}

/** The commands `publish` runs, in order, each as `[program, ...args]`. Values are checked. */
export function publishCommands(options: PublishOptions): string[][] {
  const bucket = checkValue('bucket', options.bucket);
  const prefix = checkValue('prefix', options.prefix);
  const globals = awsGlobals(options);
  const commands = [
    [
      'aws',
      's3',
      'cp',
      options.file,
      `s3://${bucket}/${prefix}/index.html`,
      ...globals,
      '--content-type',
      'text/html; charset=utf-8',
      '--cache-control',
      `max-age=${PAGE_MAX_AGE_SECONDS}`,
    ],
  ];
  if (options.distribution !== undefined) {
    const distribution = checkValue('distribution', options.distribution);
    commands.push([
      'aws',
      'cloudfront',
      'create-invalidation',
      '--distribution-id',
      distribution,
      '--paths',
      `/${prefix}/*`,
      ...globals,
    ]);
  }
  return commands;
}

/** Runs (or, with `dryRun`, prints) the publish commands. Returns 0 on success, else 1. */
export async function publish(options: PublishOptions): Promise<number> {
  const commands = publishCommands(options);
  if (options.dryRun) {
    for (const command of commands) out(formatCommand(command));
    return 0;
  }
  const runner = options.runner ?? spawnRunner;
  for (const [program, ...args] of commands) {
    if (program === undefined) continue;
    log.debug(`board: ${formatCommand([program, ...args])}`);
    const result = await runner(program, args);
    if (result.code !== 0) {
      log.error(
        `board: ${args.slice(0, 2).join(' ')} failed (exit ${result.code}): ${result.stderr.trim()}`,
      );
      return 1;
    }
  }
  out(`board: published s3://${options.bucket}/${options.prefix}/index.html`);
  return 0;
}
