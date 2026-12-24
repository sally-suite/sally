import instruction from './prompt/instruction.desk.md';
import capturePrompt from './prompt/capture.md';
import { dataRangeAnalyzeMixin } from 'chat-list/plugins/_mixins/sheet';
import { SallyServerAgentLoop } from './server-agent-loop-ui';
import { isRemoteAuthenticated } from 'chat-list/local/remote';
import { getCurrentModelConfig } from 'chat-list/local/local';

const DESK_FILE_HINT =
  'Path semantics: relative paths (no leading "/") resolve against the project directory first and fall back to the workspace root (~/.Sally) when not found in the project; paths starting with "/" or a drive letter are real absolute filesystem paths, used as-is (expand "~" to the real home directory). To read or explore project files, use file_read / file_map — a bare file name or "." resolves to the project directory. To create or edit files, use the file_edit tool; the shell tool runs in the project directory by default — use it for searches (grep), appends, batch operations and CLI commands.';

export class Start extends SallyServerAgentLoop {
  // Project memory (AGENTS.md) + skill capture protocol; the concrete paths are
  // injected server-side (agent-loop buildSystemPrompt) per run.
  instruction = `${instruction}\n\n${capturePrompt}`;

  getServerLoopFileHint(): string {
    return DESK_FILE_HINT;
  }

  async getAgentLoopRunExtras(): Promise<Record<string, unknown>> {
    // Model-source routing: the desk server resolves the source (and its
    // credentials) server-side from the source registry — no tokens travel
    // through the frontend. Only forwarded when connected to an enterprise
    // source and a non-local model is selected; otherwise the server falls
    // back to the provider heuristic (sally proxy / local provider store).
    if (!isRemoteAuthenticated()) {
      return {};
    }
    try {
      const config = await getCurrentModelConfig();
      if (config?.sourceId && config.sourceId !== 'local') {
        return { modelSourceId: config.sourceId };
      }
    } catch {
      /* ignore */
    }
    return {};
  }
}

export default new Start(dataRangeAnalyzeMixin);
