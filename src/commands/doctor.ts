/**
 * `ats doctor [--team DIR]`: checks a team's setup, one line per check, and says how to fix
 * each problem. Read-only. Exit 1 if any check fails.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { teamRoles } from '../catalog.ts';
import type { TeamConfig } from '../config/types.ts';
import { planFiles } from '../generate/plan.ts';
import { foreignFile, readManifest, sha256 } from '../generate/prepare.ts';
import { out } from '../log.ts';
import { CLI_ENTRY, ROLES_DIR } from '../paths.ts';
import { VERSION } from '../version.ts';
import { loadTeamFrom } from './team-arg.ts';

type Status = 'OK' | 'WARN' | 'FAIL';
interface Check {
  status: Status;
  text: string;
}

function tool(name: string, args: string[]): string | undefined {
  const result = spawnSync(name, args, { encoding: 'utf8', shell: process.platform === 'win32' });
  return result.status === 0 ? result.stdout.trim().split('\n')[0] : undefined;
}

function toolChecks(): Check[] {
  const checks: Check[] = [];
  const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);
  const nodeOk = major > 22 || (major === 22 && minor >= 18);
  checks.push({
    status: nodeOk ? 'OK' : 'FAIL',
    text: `node ${process.versions.node}${nodeOk ? '' : ' (22.18 or later needed)'}`,
  });
  for (const [name, args, need] of [
    ['claude', ['--version'], 'FAIL'],
    ['git', ['--version'], 'FAIL'],
    ['yarn', ['--version'], 'WARN'],
  ] as const) {
    const version = tool(name, [...args]);
    checks.push(
      version
        ? { status: 'OK', text: `${name}: ${version}` }
        : { status: need, text: `${name} not found on PATH` },
    );
  }
  if (!existsSync(CLI_ENTRY))
    checks.push({ status: 'FAIL', text: `the framework is not built (${CLI_ENTRY} missing)` });
  return checks;
}

export function generatedChecks(config: TeamConfig): Check[] {
  const checks: Check[] = [];
  const manifest = readManifest(config.root);
  if (!manifest) return [{ status: 'FAIL', text: 'roles/ was never generated: run ats prepare' }];
  if (manifest.version !== VERSION) {
    checks.push({
      status: 'WARN',
      text: `roles/ was made by ats ${manifest.version}; this is ${VERSION}: run ats prepare`,
    });
  }
  const edited = Object.entries(manifest.files).filter(([path, hash]) => {
    const file = join(config.root, path);
    return existsSync(file) && sha256(readFileSync(file, 'utf8')) !== hash;
  });
  for (const [path] of edited) {
    const kept = foreignFile(path, readFileSync(join(config.root, path), 'utf8'), manifest);
    checks.push({
      status: 'WARN',
      text: kept
        ? `${path} was edited by hand; prepare leaves it alone, so it no longer updates`
        : `${path} was edited by hand; the edit is lost at the next prepare (use overrides/)`,
    });
  }
  const stale = planFiles(config).files.filter((file) => {
    const target = join(config.root, file.path);
    if (!existsSync(target)) return true;
    const current = readFileSync(target, 'utf8');
    return current !== file.content && !foreignFile(file.path, current, manifest);
  });
  checks.push(
    stale.length === 0
      ? { status: 'OK', text: 'roles/ is up to date' }
      : { status: 'FAIL', text: `${stale.length} generated file(s) out of date: run ats prepare` },
  );
  const enabled = new Set(teamRoles(config).map((role) => role.id));
  const rolesDir = join(config.root, ROLES_DIR);
  for (const name of existsSync(rolesDir) ? readdirSync(rolesDir, { withFileTypes: true }) : []) {
    if (
      name.isDirectory() &&
      !name.name.startsWith('.') &&
      !['rules', 'templates'].includes(name.name) &&
      !enabled.has(name.name)
    ) {
      checks.push({
        status: 'WARN',
        text: `roles/${name.name} is no longer on the team; remove it when you're ready`,
      });
    }
  }
  return checks;
}

export function teamChecks(config: TeamConfig): Check[] {
  const checks: Check[] = [];
  for (const project of config.projects) {
    checks.push(
      existsSync(project.path)
        ? { status: 'OK', text: `project ${project.name}: ${project.path}` }
        : { status: 'WARN', text: `project ${project.name}: ${project.path} not found` },
    );
  }
  if (config.hub.enabled && !existsSync(join(config.root, config.hub.dir, '.git'))) {
    checks.push({ status: 'WARN', text: `the hub is on but not checked out: run ats hub clone` });
  }
  if (config.board.enabled && config.board.hosting === 'wiki' && config.board.aws) {
    checks.push({
      status: 'WARN',
      text: 'the AWS board is set up but not on: deploy modules/inflight-board, then set board.aws.bucket and board.hosting = "aws"',
    });
  }
  const ignore = existsSync(join(config.root, '.gitignore'))
    ? readFileSync(join(config.root, '.gitignore'), 'utf8')
    : '';
  if (!/^\/?roles\/?$/m.test(ignore))
    checks.push({ status: 'WARN', text: '.gitignore should list roles/ (generated files)' });
  if (!/^\/?\.claude\/?$/m.test(ignore))
    checks.push({ status: 'WARN', text: '.gitignore should list /.claude/ (generated files)' });
  return checks;
}

export async function run(args: string[]): Promise<number> {
  const { values } = parseArgs({
    args,
    options: { team: { type: 'string' }, help: { type: 'boolean', short: 'h' } },
  });
  if (values.help) {
    out('Usage: ats doctor [--team DIR]');
    return 0;
  }
  const checks = toolChecks();
  try {
    const config = loadTeamFrom(values.team);
    checks.push({
      status: 'OK',
      text: `team.toml: ${config.team.name} (${teamRoles(config).length} roles)`,
    });
    checks.push(...teamChecks(config), ...generatedChecks(config));
  } catch (error) {
    checks.push({ status: 'FAIL', text: error instanceof Error ? error.message : String(error) });
  }
  for (const check of checks) out(`${check.status.padEnd(5)} ${check.text}`);
  return checks.some((check) => check.status === 'FAIL') ? 1 : 0;
}
