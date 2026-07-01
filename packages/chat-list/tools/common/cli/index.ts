import React from 'react';
import { ITool, ChatState } from 'chat-list/types/plugin';
import api from "@api/index";
import { buildChatMessage } from 'chat-list/utils';
import { CardCliConfirm } from 'chat-list/components/card-cli-confirm';
import { isProjectRelatedOperation } from './detect';

/**
 * Show a confirmation card to the user and return a Promise that
 * resolves to true (approved) or false (cancelled).
 */
function requestUserApproval(
    command: string,
    reasonKey: string,
    context: ChatState
): Promise<boolean> {
    const { appendMsg, deleteMsg } = context;
    return new Promise<boolean>((resolve) => {
        let cardMsg: any = null;

        const handleOk = () => {
            if (cardMsg) {
                deleteMsg((cardMsg as any)._id);
            }
            resolve(true);
        };

        const handleCancel = () => {
            if (cardMsg) {
                deleteMsg((cardMsg as any)._id);
            }
            resolve(false);
        };

        const card = React.createElement(CardCliConfirm, {
            command,
            reasonKey,
            onOk: handleOk,
            onCancel: handleCancel,
        });

        cardMsg = buildChatMessage(card, 'card');
        appendMsg(cardMsg);
    });
}

/**
 * Execute a shell command and return the output.
 * This tool calls the /api/cli/stream endpoint on the server.
 *
 * Before executing commands that involve file operations (write, delete, move,
 * git commits, package installation, etc.), the tool will prompt the user for
 * approval via a confirmation card in the chat.
 */
export const execute: ITool = {
    name: 'run_cli',
    formatDisplayName: (args: any) => {
        const command = args?.command || '';
        //如果是单行,使用`,如果是多行,使用```包裹
        if (command.includes('\n')) {
            return `Run cli: \n\`\`\`\n${command}\n\`\`\``;
        }
        return `Run cli: \`${command}\``;
    },
    description: `Execute a shell command (bash/zsh) and return stdout, stderr, and exit code.
Use this for file system operations, running scripts, installing packages, git commands, etc.
- Commands run in a sandboxed shell environment with a configurable timeout (default 30s).
- For security, dangerous commands like 'sudo', 'rm -rf', etc. are blocked.
- Set cwd (current working directory) to specify where the command should run.
- Long-running commands can use increased timeout.
- IMPORTANT: Commands that modify files (write, delete, git commit, npm install, etc.) will require user approval before execution.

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
        const cmd = command as string;
        const workDir = cwd as string | undefined;
        const timeLimit = timeout as number | undefined;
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
            let processedLineCount = 0;

            await api.executeStream(
                { command: cmd, cwd: workDir, timeout: timeLimit, approved: userApproved },
                {},
                (done: boolean, text: string) => {
                    // Parse the accumulated text, extract only new lines
                    const lines = text.split('\n').filter(Boolean);
                    const newLines = lines.slice(processedLineCount);
                    processedLineCount = lines.length;
                    for (const line of newLines) {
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
                        // 检查outpu是否已换行结尾，如果是换行结尾，删除换行符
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
