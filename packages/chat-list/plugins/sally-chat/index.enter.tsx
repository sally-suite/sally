import { DataContextItem, IChatPlugin } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import instruction from './prompt/instruction.enter.md';
import capturePrompt from './prompt/capture.md';
import { dataRangeAnalyzeMixin } from 'chat-list/plugins/_mixins/sheet';
import React from 'react';
import ContextChat from 'chat-list/components/context-chat';
import APIFunction from '@api/index';
import { injectSkillsDir } from 'chat-list/utils/skills-path';
import skillPrompt from './prompt/skill.enter.md';
import { SallyServerAgentLoop } from './server-agent-loop-ui';

let skillsDirCache: string | null = null;
const getSkillsDir = async (): Promise<string> => {
  if (skillsDirCache) return skillsDirCache;
  try {
    const cfg = await APIFunction.getServerConfig();
    if (cfg?.skillsPath) {
      skillsDirCache = cfg.skillsPath;
    }
  } catch {
    // ignore
  }
  return skillsDirCache || '~/.Sally/skills';
};

const ENTER_FILE_HINT =
  'Path semantics (enterprise sandbox): all file and shell operations are confined to the current project directory on the server. Use project-relative paths (e.g. "docs/a.md" or "/docs/a.md"); paths cannot escape the project root. The shell tool runs in the project directory. Use file_read / file_map to explore and file_edit to create or modify files.';

export class Start extends SallyServerAgentLoop implements IChatPlugin {
  // Project memory (AGENTS.md) + skill capture protocol; the concrete paths are
  // injected server-side (agent-loop buildSystemPrompt) per run.
  instruction = `${instruction}\n\n${capturePrompt}`;

  getServerLoopFileHint(): string {
    return ENTER_FILE_HINT;
  }

  injectContext = async () => {
    const skillsDir = await getSkillsDir();
    return injectSkillsDir(skillPrompt, skillsDir);
  };

  renderMessageContext = (context: string, items?: DataContextItem[]) => (
    <ContextChat content={context} items={items} />
  );

  onReceive = async (message: IChatMessage) => {
    const handled = await this.handleServerAgentOnReceive(message);
    if (handled) return;
    return await super.onReceive(message);
  };
}

const start = new Start(dataRangeAnalyzeMixin);
void getSkillsDir();
export default start;
