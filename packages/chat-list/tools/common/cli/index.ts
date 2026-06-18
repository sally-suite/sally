import { ITool, ChatState } from 'chat-list/types/plugin';
import api from "@api/index";
import { buildChatMessage } from 'chat-list/utils';

/**
 * Execute a shell command and return the output.
 * This tool calls the /api/cli/stream endpoint on the server.
 */
export const execute: ITool = {
    name: 'run_cli',
    formatDisplayName: (args: any) => {
        const command = args?.command || '';
        //如果是单行,使用`,如果是多行,使用```包裹
        if (command.includes('\n')) {
            return `Run cli: \n\n\`\`\`\n\n${command}\n\n\`\`\``;
        }
        return `Run cli: \`${command}\``;
    },
    description: `Execute a shell command (bash/zsh) and return stdout, stderr, and exit code.
Use this for file system operations, running scripts, installing packages, git commands, etc.
- Commands run in a sandboxed shell environment with a configurable timeout (default 30s).
- For security, dangerous commands like 'sudo', 'rm -rf', etc. are blocked.
- Set cwd (current working directory) to specify where the command should run.
- Long-running commands can use increased timeout.

Examples:
- List files: { "command": "ls -la" }
- Git status: { "command": "git status", "cwd": "/path/to/repo" }
- Install package: { "command": "npm install lodash", "timeout": 60000 }`,
    parameters: {
        type: 'object',
        properties: {
            command: {
                type: 'string',
                description: 'The shell command to execute (bash/zsh).',
            },
            cwd: {
                type: 'string',
                description: 'Optional. Current working directory to run the command in. If not specified, uses the server default directory.',
            },
            timeout: {
                type: 'number',
                description: 'Optional. Timeout in milliseconds (default: 30000, max: 60000). Increase for long-running commands like npm install.',
            },
        },
        required: ['command'],
    },
    func: async ({ command, cwd, timeout, context }) => {
        const { appendMsg, updateMsg } = context as ChatState;
        let msg: any = null;

        try {
            let output = '';
            let exitCode = 0;

            await api.executeStream(
                { command, cwd, timeout },
                {},
                (done: boolean, text: string) => {
                    // Parse the accumulated text, extract new lines
                    const lines = text.split('\n').filter(Boolean);
                    for (const line of lines) {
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