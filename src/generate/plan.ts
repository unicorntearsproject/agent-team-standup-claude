/**
 * Plans every file `ats prepare` generates for a team, as path → content, without touching
 * the disk. `prepare.ts` writes the plan; tests inspect it directly.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type TeamRole, teamRoles } from '../catalog.ts';
import type { TeamConfig } from '../config/types.ts';
import { compilePolicy, settingsPermissions } from '../guard/index.ts';
import { FRAMEWORK_DIR, ROLES_DIR, ROOT_CLAUDE_DIR, STATE_DIR } from '../paths.ts';
import { renderTemplate } from '../template.ts';
import { templateContext } from './context.ts';
import { GENERATED_MARK, roleCommand, roleDocument, roster, teamRules } from './documents.ts';
import { mcpConfig, roleSettings, rootSettings } from './settings.ts';

export interface GeneratedFile {
  /** Path relative to the team root, with forward slashes. */
  path: string;
  content: string;
}

function json(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function frameworkFile(...parts: string[]): string {
  return readFileSync(join(FRAMEWORK_DIR, ...parts), 'utf8');
}

function markdownFiles(...parts: string[]): string[] {
  return readdirSync(join(FRAMEWORK_DIR, ...parts))
    .filter((name) => name.endsWith('.md'))
    .sort();
}

/** The team root's CLAUDE.md: the team rules, imported from `roles/`. */
function rootRules(): string {
  return [
    GENERATED_MARK,
    `@../${ROLES_DIR}/CLAUDE.md`,
    '',
    `Paths in the team rules and role briefs are relative to the file they come from, under \`${ROLES_DIR}/\`: \`rules/safety.md\` is \`${ROLES_DIR}/rules/safety.md\`.`,
    '',
  ].join('\n');
}

/** Every generated file for the team (or only for `only` roles, plus the shared files). */
export function planFiles(
  config: TeamConfig,
  only?: string[],
): { files: GeneratedFile[]; roles: TeamRole[] } {
  const roles = teamRoles(config);
  const policy = compilePolicy(config.guard, [config.root, ...config.projects.map((p) => p.path)]);
  const permissions = settingsPermissions(policy);
  const rolesRoot = join(config.root, ROLES_DIR);
  const contextFor = (dir: string) =>
    templateContext(config, roles, { fileDir: dir, packs: policy.packs, where: policy.where });
  const files: GeneratedFile[] = [];
  const add = (path: string, content: string) => files.push({ path, content });

  const shared = contextFor(rolesRoot);
  const render = (text: string, source: string) => renderTemplate(text, shared, source);
  const renderedRules = new Map<string, string>();
  for (const name of markdownFiles('rules')) {
    renderedRules.set(name, render(frameworkFile('rules', name), `rules/${name}`));
  }

  add(`${STATE_DIR}/guard.json`, json(policy));
  add(
    `${ROLES_DIR}/CLAUDE.md`,
    teamRules(config, render(frameworkFile('team', 'CLAUDE.md'), 'team/CLAUDE.md')),
  );
  add(`${ROLES_DIR}/TEAM.md`, roster(config, roles));
  add(
    `${ROLES_DIR}/desktop-sessions.md`,
    `${GENERATED_MARK}\n${render(frameworkFile('team', 'desktop-sessions.md'), 'team/desktop-sessions.md')}`,
  );
  for (const [name, text] of renderedRules)
    add(`${ROLES_DIR}/rules/${name}`, `${GENERATED_MARK}\n${text}`);
  for (const name of markdownFiles('templates')) {
    add(
      `${ROLES_DIR}/templates/${name}`,
      render(frameworkFile('templates', name), `templates/${name}`),
    );
  }
  const agentFiles = markdownFiles('agents').map((name) => ({
    name,
    text: render(frameworkFile('agents', name), `agents/${name}`),
  }));
  add(`${ROLES_DIR}/.claude/settings.json`, json(rootSettings(config, permissions)));
  add(`${ROLES_DIR}/.claude/commands/role.md`, roleCommand(roles));
  for (const agent of agentFiles) add(`${ROLES_DIR}/.claude/agents/${agent.name}`, agent.text);
  // The same tab layout at the team root, so the team folder itself can be opened.
  add(`${ROOT_CLAUDE_DIR}/settings.json`, json(rootSettings(config, permissions)));
  add(`${ROOT_CLAUDE_DIR}/CLAUDE.md`, rootRules());
  add(`${ROOT_CLAUDE_DIR}/commands/role.md`, roleCommand(roles, ROLES_DIR));
  for (const agent of agentFiles) add(`${ROOT_CLAUDE_DIR}/agents/${agent.name}`, agent.text);

  for (const role of roles) {
    if (only && only.length > 0 && !only.includes(role.id)) continue;
    const dir = `${ROLES_DIR}/${role.id}`;
    const brief = renderTemplate(
      role.brief,
      contextFor(join(rolesRoot, role.id)),
      `roles/${role.id}/brief.md`,
    );
    add(`${dir}/CLAUDE.md`, roleDocument(config, role, brief));
    // Every rule file is copied (they link to each other); the role file imports only its own.
    for (const [name, text] of renderedRules)
      add(`${dir}/.rules/${name}`, `${GENERATED_MARK}\n${text}`);
    add(`${dir}/.claude/settings.json`, json(roleSettings(config, role, permissions)));
    for (const agent of agentFiles) add(`${dir}/.claude/agents/${agent.name}`, agent.text);
    add(
      `${dir}/.mcp.json`,
      json(mcpConfig(config, role, (text) => render(text, `mcp for ${role.id}`))),
    );
  }
  return { files, roles };
}
