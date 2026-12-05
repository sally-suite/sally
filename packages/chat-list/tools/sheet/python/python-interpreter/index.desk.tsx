import { ChatState, ITool } from "chat-list/types/plugin";
import { buildChatMessage, extractCodeFromMd } from "chat-list/utils";
import { formatFileSize } from 'chat-list/utils/file';
import api from '@api/index';
import { getProjectFileService } from 'chat-list/service/file';

const codeAccumulator = new Map<string, string>();

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico']);

function isImageFile(fileName: string): boolean {
    const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
    return IMAGE_EXTENSIONS.has(ext);
}

async function findImageFiles(fileService: any, dirPath: string, outputFiles?: string[]): Promise<{ name: string; path: string; size: number }[]> {
    const images: { name: string; path: string; size: number }[] = [];
    try {
        if (outputFiles && outputFiles.length > 0) {
            // Only check the specific output files declared by the model
            for (const filePath of outputFiles) {
                try {
                    const meta = await fileService.stat(filePath);
                    if (meta && !meta.isDirectory && isImageFile(meta.name)) {
                        images.push({ name: meta.name, path: meta.path, size: meta.size });
                    }
                } catch { /* file not found, skip */ }
            }
        } else {
            // Fallback: scan entire project directory recursively
            const entries = await fileService.readDir(dirPath, { recursive: true });
            for (const entry of entries) {
                if (!entry.isDirectory && isImageFile(entry.name)) {
                    images.push({ name: entry.name, path: entry.path, size: entry.size || 0 });
                }
            }
        }
    } catch { /* best-effort */ }
    return images;
}

/**
 * Desktop version of python_interpreter.
 * Executes Python code using the local Python interpreter via the CLI channel.
 */
export const func = async ({
    code_chunks,
    is_complete = true,
    chunk_id,
    packages,
    output_files,
    explain,
    context,
}: {
    code_chunks: string[],
    is_complete?: boolean,
    chunk_id?: string,
    packages: string[],
    output_files?: string[],
    explain: string,
    context: ChatState,
}) => {
    const { appendMsg, updateMsg } = context;
    const code = extractCodeFromMd(code_chunks.join('\n'));
    const id = chunk_id || '__default__';

    // Accumulate code in memory
    const prev = codeAccumulator.get(id) || '';
    codeAccumulator.set(id, prev + '\n' + code);

    if (!is_complete) {
        return `Code chunk received. ${code.split('\n').length} lines accumulated. Send more chunks with chunk_id="${id}", then set is_complete=true to execute.`;
    }

    const fullCode = codeAccumulator.get(id) || '';
    codeAccumulator.delete(id);

    if (!fullCode.trim()) {
        return 'No code to execute.';
    }

    // Get project root path
    let projectPath = '';
    try {
        const saved = localStorage.getItem('current_project');
        if (saved) {
            const project = JSON.parse(saved);
            projectPath = project?.path || '';
        }
    } catch { /* ignore */ }

    if (!projectPath) {
        return 'No project path found. Please ensure a project is selected.';
    }

    // Show code to user
    appendMsg(buildChatMessage(`${explain}\n\`\`\`python\n${code}\n\`\`\``, 'text'));

    const fileService = getProjectFileService();
    const scriptName = `py_${Date.now()}.py`;

    try {
        // Write script
        await fileService.writeText(scriptName, fullCode);

        // Install packages
        if (packages && packages.length > 0) {
            await api.executeStream(
                { command: `pip3 install ${packages.join(' ')} -q`, timeout: 120000 },
                {},
                () => { /* silent */ }
            );
        }

        // Execute
        let stdout = '';
        let exitCode = 0;
        let streamMsg: any = null;
        let processed = 0;

        await api.executeStream(
            { command: `python3 ${scriptName}`, cwd: projectPath, timeout: 120000 },
            {},
            (done: boolean, text: string) => {
                const lines = text.split('\n').filter(Boolean);
                const newLines = lines.slice(processed);
                processed = lines.length;
                for (const line of newLines) {
                    try {
                        const p = JSON.parse(line);
                        if (p.type === 'stdout' || p.type === 'stderr') stdout += p.data;
                        else if (p.type === 'done') exitCode = p.data?.exitCode ?? 0;
                        else if (p.type === 'error') stdout += `\n[ERROR] ${p.data}`;
                    } catch { /* skip */ }
                }
                if (stdout) {
                    if (!streamMsg) {
                        streamMsg = buildChatMessage('', 'text');
                        appendMsg(streamMsg);
                    }
                    streamMsg.content = '```\n' + stdout.replace(/\n$/, '') + '\n```';
                    updateMsg?.((streamMsg as any)._id, streamMsg);
                }
            }
        );

        // Clean up
        try { await fileService.deleteFile(scriptName); } catch { /* best-effort */ }

        // Scan for image files generated by the script
        const imageFiles = await findImageFiles(fileService, projectPath, output_files);

        // Build output: stdout + image references
        let output = stdout || 'Script executed successfully (no output).';
        if (exitCode !== 0) {
            output = `Python script exited with code ${exitCode}.\n\n${stdout}`;
        }

        if (imageFiles.length > 0) {
            const imageRefs = imageFiles
                .map((img) => `**${img.name}** (${formatFileSize(img.size)})\n\nYou can show ![${img.name}](${img.path}) to user or insert it to current document by markdown format.`)
                .join('\n\n');
            output += `\n\n${imageRefs}`;
        }

        return output;
    } catch (error: any) {
        try { await fileService.deleteFile(scriptName); } catch { /* best-effort */ }
        return `Failed to execute Python script: ${error.message || error}`;
    }
};

export default {
    type: 'function',
    name: 'python_interpreter',
    description: "Execute Python code using the local Python interpreter for data analysis, calculations, and visualizations. NOTE: Cannot modify sheet formatting — use code_interpreter for that.",

    parameters: {
        type: "object",
        properties: {
            packages: {
                type: "array",
                description: "Python packages required by the script",
                items: { type: "string", description: "Package name" },
            },
            code_chunks: {
                type: "array",
                description: "Python code fragments. Concatenated to form the complete script.",
                items: { type: "string", description: "Code fragment" }
            },
            is_complete: {
                type: "boolean",
                description: "Set to false to accumulate more code, true to execute.",
                default: true
            },
            chunk_id: {
                type: "string",
                description: "Unique ID for multi-chunk tasks. Same ID across all chunks."
            },
            output_files: {
                type: "array",
                description: "Output file paths that the Python script will generate. The system will check these files after execution.",
                items: { type: "string", description: "File path" }
            },
            explain: {
                type: "string",
                description: "Explain the code in user's language"
            },
        },
        required: ['code_chunks', 'explain']
    },
    func
} as unknown as ITool;