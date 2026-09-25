/**
 * shell: execute a shell command and return stdout/stderr/exit code. This is
 * the universal executor — file writes/edits/deletes, search, package installs
 * all go through it. Commands default to the Sally workspace root; the
 * subprocess inherits the user's login environment so locally installed CLIs
 * are on PATH.
 * @module services/agent-loop/tools/shell
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import { registerTool } from '../registry';
import { SALLY_ROOT } from './fs';

const execAsync = promisify(exec);

// Sourced (best-effort) before each command so freshly installed CLIs are on PATH.
const RC_SOURCES = ['~/.zshrc', '~/.bashrc', '~/.bash_profile', '~/.profile', '~/.zprofile'];

const BLOCKED_PATTERNS = [
  /^\s*sudo\b/,
  /\brm\s+(-[a-zA-Z]*f[a-zA-Z]*r|-[a-zA-Z]*r[a-zA-Z]*f)\s+\/(\s|$)/, // rm -rf /
  /:\(\)\{.*\};:/, // fork bomb
  /\bmkfs\b/,
  /\bshutdown\b|\breboot\b/,
];

registerTool({
  definition: {
    name: 'shell',
    description: `Execute a shell command and return stdout, stderr, and exit code. Commands run in a login shell with the user's environment (PATH, rc files). The default working directory is the workspace root (~/.Sally); use cwd to change it.
Use this for file system operations (create/modify/delete files and directories), searching, running scripts, installing packages, git, etc.
- Blocked: sudo, mkfs, shutdown/reboot, 'rm -rf /'.
- Default timeout is 30s (max 120s); pass timeout for long-running commands.
- On Windows commands run via cmd; on macOS/Linux via the user's default shell.`,
    parameters: {
      type: 'object',
      properties: {
        command: {
          type: 'string',
          description: 'The shell command to execute, e.g. "ls -la" or "echo hello > notes.txt".',
        },
        cwd: {
          type: 'string',
          description: 'Optional. Working directory for the command (relative to workspace root or absolute).',
        },
        timeout: {
          type: 'number',
          description: 'Optional. Timeout in milliseconds (default: 30000, max: 120000).',
        },
      },
      required: ['command'],
    },
  },
  mode: 'server',
  execute: async (args, signal) => {
    const command = String(args.command ?? '').trim();
    if (!command) return 'Error: command is required';
    for (const pattern of BLOCKED_PATTERNS) {
      if (pattern.test(command)) return `Blocked: command rejected by safety policy: ${command}`;
    }

    const timeout = Math.min(Number(args.timeout) || 30000, 120000);
    let cwd = SALLY_ROOT;
    if (args.cwd) {
      const raw = String(args.cwd);
      cwd = path.isAbsolute(raw)
        ? raw
        : path.resolve(SALLY_ROOT, raw.replace(/^\//, ''));
      if (!cwd.startsWith(SALLY_ROOT)) {
        return 'Error: cwd must stay within the workspace root';
      }
    }

    const isWindows = process.platform === 'win32';
    const loginCommand = isWindows
      ? command
      : // Source rc files so freshly installed CLIs are on PATH, then exec.
      `${[...RC_SOURCES].filter(Boolean).map((f) => `[ -f ${f} ] && . ${f} 2>/dev/null;`).join(' ')} ${command}`;

    try {
      const result = await execAsync(loginCommand, {
        cwd,
        timeout,
        maxBuffer: 10 * 1024 * 1024,
        env: process.env,
        shell: isWindows ? undefined : (process.env.SHELL || '/bin/zsh'),
        signal,
      });
      const stdout = (result.stdout as string) || '';
      const stderr = (result.stderr as string) || '';
      let output = '';
      if (stdout.trim()) output += `stdout:\n${stdout.trimEnd()}\n`;
      if (stderr.trim()) output += `stderr:\n${stderr.trimEnd()}\n`;
      return (output || '(no output)').trimEnd() + `\nexit code: 0`;
    } catch (error: any) {
      if (error?.killed || error?.signal === 'SIGTERM') {
        return `Command timed out after ${timeout}ms.`;
      }
      const stdout = (error?.stdout as string) || '';
      const stderr = (error?.stderr as string) || '';
      const code = error?.code ?? 1;
      let output = '';
      if (stdout.trim()) output += `stdout:\n${stdout.trimEnd()}\n`;
      if (stderr.trim()) output += `stderr:\n${stderr.trimEnd()}\n`;
      return (output || `Error: ${String(error?.message ?? error)}`).trimEnd() + `\nexit code: ${code}`;
    }
  },
});
