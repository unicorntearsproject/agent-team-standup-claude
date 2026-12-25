/**
 * `ats prepare [role…] [--team DIR] [--check]`: generates the role folders from team.toml
 * and the framework catalog. With `--check` it writes nothing and exits 1 if any generated
 * file is missing or out of date (for CI and `ats doctor`).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { planFiles } from '../generate/plan.ts';
import { writePlan } from '../generate/prepare.ts';
import { log, out } from '../log.ts';
import { loadTeamFrom } from './team-arg.ts';

export async function run(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      team: { type: 'string' },
      check: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    out('Usage: ats prepare [role…] [--team DIR] [--check]');
    out('Generates roles/ from team.toml. Run it after changing team.toml or upgrading.');
    return 0;
  }
  const config = loadTeamFrom(values.team);
  const { files, roles } = planFiles(config, positionals);
  if (values.check) {
    const stale = files.filter((file) => {
      const target = join(config.root, file.path);
      return !existsSync(target) || readFileSync(target, 'utf8') !== file.content;
    });
    for (const file of stale) out(`out of date: ${file.path}`);
    out(
      stale.length === 0
        ? 'prepare: up to date'
        : `prepare: ${stale.length} file(s) out of date; run ats prepare`,
    );
    return stale.length === 0 ? 0 : 1;
  }
  const result = writePlan(config.root, files);
  const prepared = positionals.length > 0 ? positionals : roles.map((role) => role.id);
  out(
    `prepared ${prepared.join(', ')}: ${result.written.length} file(s) written, ${result.unchanged.length} unchanged`,
  );
  for (const path of result.skipped)
    log.warn(`${path} was not written by ats, so it was left alone; move it aside to get ours`);
  return 0;
}
