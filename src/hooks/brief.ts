/**
 * Reads a role's generated CLAUDE.md with its `@.rules/…` imports expanded inline, for hooks
 * that hand a role's brief to a session that didn't start in the role's folder (the VS Code
 * "tab per role" layout).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROLES_DIR } from '../paths.ts';

export function expandedBrief(root: string, role: string): string | undefined {
  const dir = join(root, ROLES_DIR, role);
  const main = join(dir, 'CLAUDE.md');
  if (!existsSync(main)) return undefined;
  return readFileSync(main, 'utf8').replace(
    /^@(\.rules\/[a-z0-9-]+\.md)$/gm,
    (line, path: string) => {
      const file = join(dir, path);
      return existsSync(file) ? readFileSync(file, 'utf8').trim() : line;
    },
  );
}
