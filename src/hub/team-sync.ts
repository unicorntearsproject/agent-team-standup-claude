/** Runs the hub sync for a loaded team, with the agent-wiki rebuild at the team's pinned version. */
import { join } from 'node:path';
import type { TeamConfig } from '../config/types.ts';
import { agentWikiRebuild, type SyncResult, syncHub } from './sync.ts';

export function syncTeamHub(
  config: TeamConfig,
  rebuild = process.env.ATS_HUB_REBUILD !== '0',
): SyncResult {
  return syncHub({
    dir: join(config.root, config.hub.dir),
    branch: config.hub.branch,
    remote: config.hub.remote,
    ...(rebuild ? { rebuild: agentWikiRebuild(config.hub.agent_wiki_version) } : {}),
  });
}
