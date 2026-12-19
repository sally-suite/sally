/**
 * file_edit: precise file editing with exact-match anchors (same semantics as
 * Claude Code's Edit/Write tools). Three operations:
 * - replace: old_text must match exactly once (0 or >1 matches → error)
 * - create:  no old_text → create the file with new_text (dirs auto-created)
 * - insert:  insert_line N → insert new_text before line N (N = line_count+1
 *            appends); 1-indexed
 * @module services/agent-loop/tools/file-edit
 */

import fs from 'fs/promises';
import path from 'path';
import { registerTool } from '../registry';
import { SALLY_ROOT, validatePathSafe, getProjectRoot } from './fs';

registerTool({
  definition: {
    name: 'file_edit',
    description: `Edit a file with exact-match anchors. Three operations:
1. Replace (default): provide old_text (a verbatim snippet from the file, unique in it) and new_text. Fails if old_text appears 0 times or more than once — include more surrounding lines to make it unique.
2. Create: omit old_text → creates the file with new_text (parent directories are created automatically).
3. Insert: provide insert_line (1-indexed) → inserts new_text BEFORE that line; use line_count+1 to append.
Workflow: file_read first to get the verbatim text, then edit. Prefer this over shell for structured changes; use shell for appends and batch substitutions.`,
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'File path. Relative without a leading "/" (e.g. "src/main.py"): resolved against the project directory first, then the workspace root (~/.Sally). A path starting with "/" is a real absolute filesystem path, used as-is.',
        },
        old_text: {
          type: 'string',
          description: 'Verbatim text to replace. Must appear exactly once in the file. Omit to create a new file.',
        },
        new_text: {
          type: 'string',
          description: 'Replacement text (replace), file content (create), or inserted text (insert_line).',
        },
        insert_line: {
          type: 'number',
          description: 'Optional. 1-indexed line to insert new_text before. Use total line count + 1 to append at EOF.',
        },
      },
      required: ['path', 'new_text'],
    },
  },
  mode: 'server',
  execute: async (args, signal) => {
    void signal;
    const relPath = String(args.path ?? '');
    const newText = String(args.new_text ?? '');
    const oldText = args.old_text === undefined || args.old_text === null ? undefined : String(args.old_text);
    const insertLine = args.insert_line === undefined ? undefined : Number(args.insert_line);
    if (!relPath) return 'Error: path is required';

    let absolutePath: string;
    try {
      // Write semantics: relative paths always resolve into the project
      // directory (the target may not exist yet when creating files).
      absolutePath = validatePathSafe(relPath, { write: true });
    } catch (e: any) {
      return `Error: invalid path "${relPath}"${e?.message ? ` (${e.message})` : ''}`;
    }

    /** Real on-disk location, project-relative when inside the project. */
    const displayPath = (() => {
      const projectRoot = getProjectRoot();
      if (projectRoot) {
        const rel = path.relative(projectRoot, absolutePath);
        if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
          return rel.split(path.sep).join('/');
        }
      }
      return absolutePath;
    })();

    // ── Create ────────────────────────────────────────────────────────────
    if (oldText === undefined && insertLine === undefined) {
      if (!newText) return 'Error: new_text is required';
      await fs.mkdir(path.dirname(absolutePath), { recursive: true });
      let existed = false;
      try {
        await fs.access(absolutePath);
        existed = true;
      } catch { /* not exists — fine */ }
      await fs.writeFile(absolutePath, newText.endsWith('\n') ? newText : newText + '\n', 'utf-8');
      // In-project file → nudge the model to link it so the user can click-preview.
      const linkHint = !displayPath.startsWith('/')
        ? ` When mentioning it in your reply, render it as a markdown link [${path.basename(displayPath)}](${displayPath}) so the user can click to open the file preview (use the project-relative path, never an absolute path).`
        : '';
      return existed ? `Overwrote ${displayPath}.${linkHint}` : `Created ${displayPath}.${linkHint}`;
    }

    // ── Load existing file ────────────────────────────────────────────────
    let content: string;
    try {
      content = await fs.readFile(absolutePath, 'utf-8');
    } catch {
      return `Error: file not found: ${displayPath}. Create it first (omit old_text to create).`;
    }

    // ── Insert ────────────────────────────────────────────────────────────
    if (insertLine !== undefined) {
      if (!Number.isInteger(insertLine) || insertLine < 1) {
        return 'Error: insert_line must be a positive integer (1-indexed)';
      }
      const lines = content.split('\n');
      // File ends with a trailing newline → split yields a phantom last "".
      const effectiveCount = content.endsWith('\n') ? lines.length - 1 : lines.length;
      if (insertLine > effectiveCount + 1) {
        return `Error: insert_line ${insertLine} is beyond EOF (file has ${effectiveCount} lines; use ${effectiveCount + 1} to append)`;
      }
      const index = Math.min(insertLine - 1, lines.length);
      const inserted = newText.endsWith('\n') ? newText : newText + '\n';
      const insertedCount = inserted.split('\n').length - 1;
      lines.splice(index, 0, inserted.replace(/\n$/, ''));
      let out = lines.join('\n');
      // Keep a single trailing newline for the common insert-at-EOF case.
      if (!out.endsWith('\n')) out += '\n';
      await fs.writeFile(absolutePath, out, 'utf-8');
      return `Inserted ${insertedCount} line(s) before line ${insertLine} of ${displayPath}`;
    }

    // ── Replace ───────────────────────────────────────────────────────────
    if (!oldText) return 'Error: old_text is empty; omit it entirely to create a new file';
    const occurrences = content.split(oldText).length - 1;
    if (occurrences === 0) {
      return `Error: old_text not found in ${relPath}. Copy the text verbatim from a recent file_read (whitespace and indentation matter).`;
    }
    if (occurrences > 1) {
      return `Error: old_text matches ${occurrences} places in ${relPath}. Include more surrounding lines to make it unique.`;
    }
    await fs.writeFile(absolutePath, content.replace(oldText, () => newText), 'utf-8');
    return `Edited ${displayPath}: replaced 1 occurrence.`;
  },
});
