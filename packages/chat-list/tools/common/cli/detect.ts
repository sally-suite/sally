/**
 * Detects whether a shell command involves project-related file operations
 * that should require user approval before execution.
 */

const fileWritePatterns: { pattern: RegExp; category: string }[] = [
  // File write/overwrite via redirection
  { pattern: />\s*\S/, category: 'file_write' },
  { pattern: />>\s*\S/, category: 'file_append' },

  // tee – writes to files
  { pattern: /\btee\b/, category: 'file_write' },

  // File creation
  { pattern: /\btouch\b/, category: 'file_create' },
  { pattern: /\bmkdir\b/, category: 'file_create' },
  { pattern: /\bmktemp\b/, category: 'file_create' },

  // File deletion
  { pattern: /\brm\b/, category: 'file_delete' },
  { pattern: /\brmdir\b/, category: 'file_delete' },
  { pattern: /\bunlink\b/, category: 'file_delete' },

  // File move/rename
  { pattern: /\bmv\b/, category: 'file_move' },

  // File copy
  { pattern: /\bcp\b/, category: 'file_copy' },
  { pattern: /\brsync\b/, category: 'file_copy' },

  // Git write operations
  { pattern: /\bgit\s+(?:add|commit|push|checkout|reset|stash\s+pop|merge|rebase|branch\s+-D|tag|rm)\b/, category: 'git_write' },

  // Package management
  { pattern: /\b(?:npm|yarn|pnpm)\s+(?:install|add|remove|update|upgrade|uninstall)\b/, category: 'package_manager' },
  { pattern: /\bpip\s+(?:install|uninstall)\b/, category: 'package_manager' },
  { pattern: /\bcargo\s+(?:install|add|build)\b/, category: 'package_manager' },

  // Formatters / linters with write flags
  { pattern: /\bprettier\b.*--write/, category: 'formatter_write' },
  { pattern: /\beslint\b.*--fix/, category: 'formatter_write' },

  // In-place sed
  { pattern: /\bsed\b.*\s+-i/, category: 'file_edit' },
  { pattern: /\bawk\b.*-i\s+inplace/, category: 'file_edit' },

  // chmod / chown – permission changes
  { pattern: /\bchmod\b/, category: 'permission_change' },
  { pattern: /\bchown\b/, category: 'permission_change' },
];

// Patterns that are always safe and should NOT trigger approval
const safePatterns: RegExp[] = [
  // Read-only commands
  /^\s*(?:ls|cat|head|tail|less|more|grep|find|echo|printf|pwd|which|type|whoami|date|env|printenv)\b/,
  // Git read-only
  /^\s*git\s+(?:status|log|diff|show|branch|tag\s+-l|stash\s+list|remote\s+-v|rev-parse|ls-files|describe|blame|grep|fetch\b)/,
  // Package manager read-only
  /^\s*(?:npm|yarn|pnpm)\s+(?:list|info|outdated|audit|why|explain|config\s+list)\b/,
  // npm/yarn run, test
  /^\s*(?:npm|yarn|pnpm)\s+run\b/,
  /^\s*(?:npm|yarn|pnpm)\s+test\b/,
  // cd, export, source, alias
  /^\s*(?:cd|export|source|alias|unalias)\b/,
  // read-only file ops
  /^\s*(?:file|stat|du|df|wc|sort|uniq|tr|cut|column|xxd|hexdump|od)\b/,
  // Read operations that are likely not destructive
  /^\s*(?:open\b|xdg-open\b)/,
];

/**
 * Check if a shell command is a purely read-only/query operation that
 * does not need user approval.
 */
function isSafeCommand(command: string): boolean {
  for (const pattern of safePatterns) {
    if (pattern.test(command.trim())) {
      return true;
    }
  }
  return false;
}

/**
 * Check if the command string itself references a .Sally path.
 * e.g., "mkdir -p ~/.Sally/skills/hello" or "cd /Users/xxx/.Sally/data && npm install"
 */
function isUnderSallyCommand(command: string): boolean {
  // Match .Sally appearing as a directory in the command string
  // ~/.Sally, /Users/xxx/.Sally/, C:\Users\xxx\.Sally\, or .Sally/
  return /\.Sally[/\\]/i.test(command) || /~[/\\]?\.Sally/i.test(command) || /\.Sally$/i.test(command);
}

/**
 * Check if the cwd path is under ~/.Sally (compatible with Windows and Mac).
 * - Mac/Linux: /Users/xxx/.Sally/... or /home/xxx/.Sally/...
 * - Windows: C:\Users\xxx\.Sally\... or similar
 * - Also matches paths starting with ~/.Sally
 */
function isUnderSallyDir(cwd: string): boolean {
  // Match /.Sally/ or \.Sally\ or /.Sally at end of string
  // This covers all platform path separators
  return /[/\\]\.Sally([/\\]|$)/i.test(cwd) || /^~[/\\]\.Sally/i.test(cwd);
}

/**
 * Check if a command involves project-related file operations that
 * require user approval before execution.
 *
 * When the command references a .Sally path or cwd is under ~/.Sally,
 * all operations are considered safe and skip approval automatically.
 *
 * Returns null if no risky operation is detected, or an object with
 * the category and a human-readable reason if approval is needed.
 */
export function isProjectRelatedOperation(
  command: string,
  cwd?: string
): null | { category: string; reasonKey: string } {
  const trimmed = command.trim();
  if (!trimmed) return null;

  // Commands referencing .Sally paths are always safe, skip approval
  // This covers both:
  //   1. cwd set to ~/.Sally (e.g., { command: "mkdir -p hello", cwd: "/Users/xxx/.Sally" })
  //   2. Command itself contains .Sally path (e.g., "mkdir -p ~/.Sally/skills/hello")
  if (isUnderSallyCommand(trimmed) || (cwd && isUnderSallyDir(cwd))) {
    return null;
  }

  // If the command is purely safe, skip check
  if (isSafeCommand(trimmed)) {
    return null;
  }

  // Check against write patterns
  for (const { pattern, category } of fileWritePatterns) {
    if (pattern.test(trimmed)) {
      return {
        category,
        reasonKey: getReasonKeyForCategory(category),
      };
    }
  }

  return null;
}

function getReasonKeyForCategory(category: string): string {
  const reasonKeys: Record<string, string> = {
    file_write: 'cli_confirm.reason_file_write',
    file_append: 'cli_confirm.reason_file_append',
    file_create: 'cli_confirm.reason_file_create',
    file_delete: 'cli_confirm.reason_file_delete',
    file_move: 'cli_confirm.reason_file_move',
    file_copy: 'cli_confirm.reason_file_copy',
    file_edit: 'cli_confirm.reason_file_edit',
    git_write: 'cli_confirm.reason_git_write',
    package_manager: 'cli_confirm.reason_package_manager',
    formatter_write: 'cli_confirm.reason_formatter_write',
    permission_change: 'cli_confirm.reason_permission_change',
  };
  return reasonKeys[category] || 'cli_confirm.reason_file_write';
}