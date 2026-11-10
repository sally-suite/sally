import instruction from './prompt/instruction.desk.md';
import { dataRangeAnalyzeMixin } from 'chat-list/plugins/_mixins/sheet';
import { SallyServerAgentLoop } from './server-agent-loop-ui';
import {
  getRemoteBaseUrl,
  getRemoteTokenSync,
  isRemoteAuthenticated,
} from 'chat-list/local/remote';

const DESK_FILE_HINT =
  'Path semantics: relative paths (no leading "/") resolve against the project directory first and fall back to the workspace root (~/.Sally) when not found in the project; paths starting with "/" or a drive letter are real absolute filesystem paths, used as-is (expand "~" to the real home directory). To read or explore project files, use file_read / file_map — a bare file name or "." resolves to the project directory. To create or edit files, use the file_edit tool; the shell tool runs in the project directory by default — use it for searches (grep), appends, batch operations and CLI commands.';

export class Start extends SallyServerAgentLoop {
  instruction = instruction;

  getServerLoopFileHint(): string {
    return DESK_FILE_HINT;
  }

  getAgentLoopRunExtras(): Record<string, unknown> {
    const project = this.context.currentProject;
    if (project?.backend === 'remote' || !isRemoteAuthenticated()) {
      return {};
    }
    return {
      llmBackend: 'remote',
      enterpriseBaseUrl: getRemoteBaseUrl(),
      enterpriseToken: getRemoteTokenSync(),
    };
  }
}

export default new Start(dataRangeAnalyzeMixin);
