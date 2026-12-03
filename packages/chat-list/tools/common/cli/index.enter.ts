import { ITool, ChatState } from 'chat-list/types/plugin';
import api from "@api/index";
import { buildChatMessage } from 'chat-list/utils';
import { isProjectRelatedOperation } from './detect';
import { requestUserApproval } from '../approval';
import commandDesc from './prompts/command.md';
/**
 * Execute a shell command and return the output.
 * This tool calls the /api/cli/stream endpoint on the server.
 *
 * Enterprise version:
 * - Sends `projectId` so the server can confine the working directory to the
 *   current user's project sandbox (per-user isolation).
 * - Any LLM-provided absolute `cwd` outside the current project is dropped;
 *   the server resolves the project sandbox root itself.
 *
 * Before executing commands that involve file operations (write, delete, move,
 * git commits, package installation, etc.), the tool will prompt the user for
 * approval via a confirmation card in the chat.
 */
export const execute: ITool = {
    name: 'run_cli',
    formatDisplayName: (args: any) => {
        const command = args?.command || '';
        // Single line: backticks; multiline: fenced code block
        if (command.includes('\n')) {
            return `Run cli: \n\`\`\`\n${command}\n\`\`\``;
        }
        return `Run cli: \`${command}\``;
    },
    description: `Execute a shell command and return stdout, stderr, and exit code.
IMPORTANT - DEFAULT SHELLS: On Windows the default shell is PowerShell — Windows PowerShell 5.1 (powershell.exe) is preferred first, falling back to pwsh (PowerShell 7+) if 5.1 is unavailable. cmd.exe is used ONLY as a last-resort fallback when no PowerShell is available. On macOS/Linux the default is bash/zsh.
Use this for file system operations, running scripts, installing packages, git commands, etc.
- Commands run in a sandboxed shell environment with a configurable timeout (default 30s).
- For security, dangerous commands like 'sudo', 'rm -rf', etc. are blocked.
- Commands always run inside the current project directory. Do NOT pass absolute paths outside the project.
- Long-running commands can use increased timeout.
- Optional 'shell' selects the shell. Default 'auto' = powershell(5.1)/pwsh(7+) on Windows (cmd only if PowerShell is unavailable), bash/zsh on macOS/Linux. Use 'powershell'/'pwsh' for PowerShell syntax (e.g. Get-ChildItem, pipelines) and 'cmd' for cmd syntax (e.g. %VAR%, set X=1).
- IMPORTANT: Commands that modify files (write, delete, git commit, npm install, etc.) will require user approval before execution.
- IMPORTANT: Follow the "CLI Command Writing Guide" in the 'command' parameter description. On Windows write PowerShell syntax, NOT cmd syntax.

Examples:
- List files: { "command": "ls -la" }
- Git status: { "command": "git status" }
- Install package: { "command": "npm install lodash", "timeout": 60000 }
- List with PowerShell: { "command": "Get-ChildItem -Force", "shell": "powershell" }`,
    parameters: {
        type: 'object',
        properties: {
            command: {
                type: 'string',
                description: commandDesc,
            },
            cwd: {
                type: 'string',
                description: 'Optional. Relative path inside the current project to run the command in. Absolute paths outside the project are rejected by the server.',
            },
            timeout: {
                type: 'number',
                description: 'Optional. Timeout in milliseconds (default: 30000, max: 60000). Increase for long-running commands like npm install.',
            },
            shell: {
                type: 'string',
                enum: ['auto', 'cmd', 'powershell', 'pwsh', 'bash', 'zsh'],
                description: "Optional. Which shell to run the command in. Default 'auto': on Windows it uses PowerShell — Windows PowerShell 5.1 (powershell.exe) first, then pwsh(7+), and cmd.exe only if PowerShell is unavailable; on macOS/Linux it uses bash/zsh. Use 'powershell'/'pwsh' for PowerShell syntax, 'cmd' for cmd syntax.",
            },
        },
        required: ['command'],
    },
    func: async ({ command, cwd, timeout, shell, context }) => {
        const { appendMsg, updateMsg, currentProject } = context as ChatState;
        const cmd = command as string;
        // Enterprise: always send the current project id — the server resolves
        // the user's project sandbox and confines cwd to it.
        const projectId = currentProject?.id;
        // Only forward an explicit RELATIVE cwd from the LLM; absolute paths
        // (which may point outside the sandbox) are dropped — the server
        // decides the project root.
        const workDir = (cwd && !/^([a-zA-Z]:[\\/]|\/|~)/.test(String(cwd)))
            ? cwd
            : undefined;
        const timeLimit = timeout as number | undefined;
        const shellKind = (shell as string | undefined) || 'auto';
        let msg: any = null;

        // Check if the command involves project-related file operations.
        // If so, show a confirmation card and wait for user approval.
        // The `approved` flag is sent to the backend to bypass the dangerous-pattern
        // check when the user has explicitly reviewed and allowed the command.
        let userApproved = false;
        const operationCheck = isProjectRelatedOperation(cmd, workDir);
        if (operationCheck) {
            const approved = await requestUserApproval(cmd, operationCheck.reasonKey, context as ChatState);
            if (!approved) {
                return 'Command cancelled by user.';
            }
            userApproved = true;
        }

        try {
            let output = '';
            let exitCode = 0;
            let processedChars = 0;

            await api.executeStream(
                { command: cmd, projectId, cwd: workDir, timeout: timeLimit, shell: shellKind, approved: userApproved },
                {},
                (done: boolean, text: string) => {
                    // The server streams one JSON object per line. `text` is the
                    // full accumulated response and a single line can arrive
                    // split across two fetch chunks. Only advance the processed
                    // offset past complete lines; an incomplete tail line stays
                    // for the next callback so no output is ever dropped.
                    const slice = text.slice(processedChars);
                    const lastNewline = done ? slice.length : slice.lastIndexOf('\n');
                    const complete = lastNewline === -1 ? '' : slice.slice(0, lastNewline);
                    const tail = lastNewline === -1 ? slice : slice.slice(lastNewline + 1);
                    processedChars = text.length - tail.length;
                    for (const line of complete.split('\n')) {
                        if (!line) continue;
                        try {
                            const parsed = JSON.parse(line);
                            if (parsed.type === 'stdout' || parsed.type === 'stderr') {
                                output += parsed.data;
                            } else if (parsed.type === 'done') {
                                exitCode = parsed.data?.exitCode ?? 0;
                            } else if (parsed.type === 'error') {
                                output += `\n[ERROR] ${parsed.data}`;
                            }
                        } catch (e) {
                            // Not a complete JSON line yet, skip
                        }
                    }

                    // Append and update the message only when there's actual output
                    if (output) {
                        if (!msg) {
                            msg = buildChatMessage('', 'text');
                            appendMsg(msg);
                        }
                        // Strip trailing newline from output when present
                        if (output.endsWith('\n')) {
                            output = output.slice(0, -1);
                        }
                        msg.content = '```\n' + output + '\n```';
                        updateMsg((msg as any)._id, msg);
                    }
                }
            );

            if (exitCode !== 0) {
                return `Command failed with exit code ${exitCode}.\n\n${output}`;
            }
            return output || 'Command executed successfully (no output).';
        } catch (error: any) {
            msg = buildChatMessage(`Failed to execute command: ${error.message || error}`, 'text');
            appendMsg(msg);
            return msg.content;
        }
    },
};

export default execute;
