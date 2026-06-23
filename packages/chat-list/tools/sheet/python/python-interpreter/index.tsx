/* eslint-disable no-inner-declarations */
import { ChatState, ITool } from "chat-list/types/plugin";
import instruction from './instruction.md';
import { buildChatMessage, extractCodeFromMd } from "chat-list/utils";
import { createXlsxFile, prepareFolder, writeFile, runFunction, readFilesToData, convertFileToMark, updateFileToSheet, prepareFont, readFileToBase64, initEnv } from '../util';
import CardDownloadFile from 'chat-list/components/card-download-from-python';
import React from "react";
import sheetApi from '@api/sheet';
import slideApi from '@api/slide';
import { getProjectFileService } from 'chat-list/service/file';

import CardFolder, { FolderList } from 'chat-list/components/card-folder';
import i18n from 'chat-list/locales/i18n';
import { pipInstall } from '../util';
let initialize = false;
/**
 * Code generation and run it in Python
 */
export const func = async ({
    active_sheet,
    code_chunks,
    is_complete = true,
    chunk_id,
    chunk_index = 0,
    is_multi_step_task = false,
    task_step = 1,
    total_steps = 1,
    task_description,
    next_step_hint,
    packages,
    output_files,
    explain,
    context,
    file_name,
    input_file_paths = []
}: {
    active_sheet: string,
    code_chunks: string[],
    is_complete?: boolean,
    chunk_id?: string,
    chunk_index?: number,
    is_multi_step_task?: boolean,
    task_step?: number,
    total_steps?: number,
    task_description?: string,
    next_step_hint?: string,
    packages: string[],
    output_files: string[],
    explain: string,
    context: ChatState,
    file_name?: string,
    input_file_paths?: string[]
}) => {
    console.log('output_files', output_files);

    // 合并代码片段
    const finalCode = code_chunks.join('\n');

    if (!initialize) {
        await initEnv();
        initialize = true;
    }

    if (packages && packages.length > 0) {
        await pipInstall(packages);
    }

    const { appendMsg, docType, platform, setPreview, user } = context;

    // 如果是多步骤任务，显示当前步骤信息
    if (is_multi_step_task && total_steps > 1) {
        const stepInfo = `**Step ${task_step} of ${total_steps}:** ${task_description || 'Processing data'}`;
        const stepMsg = buildChatMessage(`\n${stepInfo}\n`, 'text');
        appendMsg(stepMsg);
    }

    const code = extractCodeFromMd(finalCode);
    const resMsg = buildChatMessage(`${explain}\n\`\`\`python\n${code}\n\`\`\``, 'text');
    appendMsg(resMsg);

    await prepareFolder(['/input'], false);
    await prepareFolder(['/output'], false);

    // ── Write user-uploaded files into Pyodide /input ────────────────────────
    // The model specifies which file paths it needs via `input_file_paths`.
    // We fetch the buffer from the project file service and write it to /input/<fileName>.
    if (input_file_paths && input_file_paths.length > 0) {
        const usedNames = new Set<string>();
        const missingFiles: string[] = [];

        const fs = getProjectFileService();
        if (!fs) {
            return "No project selected. Please select a project first.";
        }

        const getUniqueName = (fileName: string) => {
            if (!usedNames.has(fileName)) {
                usedNames.add(fileName);
                return fileName;
            }
            const dot = fileName.lastIndexOf('.');
            const base = dot > 0 ? fileName.slice(0, dot) : fileName;
            const ext = dot > 0 ? fileName.slice(dot) : '';
            let i = 1;
            let candidate = `${base} (${i})${ext}`;
            while (usedNames.has(candidate)) {
                i += 1;
                candidate = `${base} (${i})${ext}`;
            }
            usedNames.add(candidate);
            return candidate;
        };

        for (const filePath of input_file_paths) {
            if (filePath.startsWith('/input/')) {
                const fileName = filePath.split('/').pop() || ""
                if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls') || fileName.endsWith('.xlsm') || fileName.endsWith('.csv')) {
                    const wboutArrayBuffer = await createXlsxFile();
                    const inputFileName = 'data.xlsx';
                    await writeFile(`/input/${inputFileName}`, wboutArrayBuffer);
                    continue;
                }
            }
            const meta = await fs.stat(filePath);
            const buffer = await fs.readBinary(filePath) as unknown as ArrayBuffer;
            if (!meta || !buffer) {
                missingFiles.push(filePath);
                continue;
            }
            const targetName = getUniqueName(meta.name);
            await writeFile(`/input/${targetName}`, buffer);
        }

        if (missingFiles.length > 0) {
            return `Some input files are missing in current session: ${missingFiles.join(', ')}. Please ask user to re-upload and retry.`;
        }
    } else {
        if (docType == 'sheet') {
            // const sheetInfo = await sheetApi.getSheetInfo();
            const wboutArrayBuffer = await createXlsxFile();
            await writeFile('/input/data.xlsx', wboutArrayBuffer);
        }
    }
    // ─────────────────────────────────────────────────────────────────────────

    await prepareFont(i18n.resolvedLanguage);
    const result = await runFunction(code, 'main');
    const fileData = await readFilesToData('/output');
    console.log('output', fileData);
    // await updateFileToSheet(active_sheet, fileData);
    const fileContents = await convertFileToMark(fileData);
    console.log('fileContents', fileContents);
    if (!fileContents || fileContents.length <= 0) {
        return `Script run completed, here is execution result:\n\n${result}`;
    }
    let summary = `Script run completed, here is execution result:\n\n${result}`;
    let hasImages = false;
    // let hasSheetData = false;
    // 找到这段循环，替换内部逻辑
    for (let i = 0; i < fileContents.length; i++) {
        const { type, content, modelContent, data, path, name } = fileContents[i]; // ✨ 解构新增 modelContent

        const exist = output_files?.some((fileName) => {
            if (fileName.startsWith('/output')) {
                return fileName === path;
            }
            return fileName === `${name}.${type}`;
        });
        if (!exist) continue;

        if (content) {
            // ✨ 给用户展示完整内容
            const resMsg = buildChatMessage(`${content}`, 'text');
            appendMsg(resMsg);
        }

        if (type === 'pptx') {
            const base64data = await readFileToBase64(path, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
            await slideApi?.insertSlidesFromBase64?.(base64data);
            summary += 'Generating presentation task completed!';
        } else if (type === 'xlsx') {
            // hasSheetData = true;
            // for await (const item of data) {
            //     const file = item as { name: string; data: any[][]; };
            //     const { name: sheetName } = file;
            //     if (file?.data?.length > 0 && file?.data[0].length > 0) {
            //         const n = await sheetApi.initSheet(sheetName);
            //         await sheetApi.setValues(file?.data || [], n);
            //         summary += `\n\nData from ${sheetName} in file ${file.name} is updated to sheet ${n} of the current workbook.`
            //     }
            // }
            // ✨ summary 用 modelContent（精简），不用 content（完整表格）
            summary += `\n\nTask completed.\n${modelContent}`;
        } else if (type === 'png' || type === 'jpeg') {
            hasImages = true;
            // ✨ 其他类型也用 modelContent
            summary += `\n\nTask completed, result:\n\n${modelContent}`;
        } else {
            // ✨ 其他类型也用 modelContent
            summary += `\n\nTask completed, result:\n\n${modelContent}`;
        }
    }

    // Build usage hint for generated files
    const usageHintParts: string[] = [];
    // if (hasSheetData) {
    //     usageHintParts.push(
    //         '> **Notice:** xlsx/csv data has been auto-inserted into the current sheet. ' +
    //         'This tool runs in an isolated environment — do NOT call other APIs to insert data. Focus on analysis and results.'
    //     );
    // }
    if (hasImages) {
        usageHintParts.push(
            '> **Image URL Notice:** Use the exact image URLs from `![name](url)` above when referencing images in subsequent tool calls — do NOT fabricate or guess URLs.'
        );
    }
    if (usageHintParts.length > 0) {
        summary += '\n\n' + usageHintParts.join('\n\n');
    }

    if (fileData.length > 0) {
        if (docType == 'chat') {
            setPreview?.({
                title: i18n.t('coder:folder', 'Folder'),
                component: (
                    <FolderList folders={['/output']} expand={true} />
                )
            });
        } else {
            const folderMsg = buildChatMessage(<CardFolder folders={['/output']} />, 'card', 'assistant');
            appendMsg(folderMsg);
        }

    }

    // 如果是多步骤任务但不是最后一步，返回提示要求继续下一步
    if (is_multi_step_task && task_step < total_steps) {
        return {
            __requires_next_step: true,
            current_step: task_step,
            total_steps: total_steps,
            summary: summary,
            message: `✅ Step ${task_step} of ${total_steps} completed.\n\n${next_step_hint || 'Please proceed to the next step of the task.'}`
        };
    }

    return summary;
};

export default {
    type: 'function',
    name: 'python_interpreter',
    description: "Run Python in an isolated environment for complex data analysis, statistical tasks, and generating visualizations. NOTE: It cannot directly modify the current spreadsheet's formatting or styles (like background colors). Use code_interpreter for formatting tasks.",

    parameters: {
        "type": "object",
        "properties": {
            "packages": {
                "type": "array",
                "description": `Python packages required by the script`,
                "items": {
                    "type": "string",
                    "description": `Python package name`
                },
            },
            "code_chunks": {
                "type": "array",
                "description": instruction,
                "items": {
                    "type": "string",
                    "description": "A fragment of Python code"
                }
            },
            "is_complete": {
                "type": "boolean",
                "description": "Whether the code is complete. Set to false if more code will be generated in next calls. Default is true.",
                "default": true
            },
            "chunk_id": {
                "type": "string",
                "description": "Unique identifier for this code generation task. Use same ID for all chunks of the same task."
            },
            "chunk_index": {
                "type": "number",
                "description": "Index of this chunk (0-based). Increment for each new chunk.",
                "default": 0
            },
            // Task decomposition parameters
            "is_multi_step_task": {
                "type": "boolean",
                "description": "Set to true if this is part of a multi-step task decomposition. Use this for complex tasks that can be logically divided into independent steps.",
                "default": false
            },
            "task_step": {
                "type": "number",
                "description": "Current step number (1-based) in the multi-step task.",
                "default": 1
            },
            "total_steps": {
                "type": "number",
                "description": "Total number of steps in this multi-step task.",
                "default": 1
            },
            "task_description": {
                "type": "string",
                "description": "Brief description of what this step accomplishes. Required when is_multi_step_task is true."
            },
            "next_step_hint": {
                "type": "string",
                "description": "Hint for what the next step should do. Include this in all steps except the last one."
            },
            'output_files': {
                "type": "array",
                "description": "Filenames (without path) of the files your script creates in /output/. These will be shown to the user. Example: ['chart.png', 'report.md'] for a script that saves /output/chart.png and /output/report.md.",
                "items": {
                    "type": "string",
                    "description": "Filename only, e.g. 'chart.png', not '/output/chart.png'"
                }
            },
            'explain': {
                "type": "string",
                "description": `Explain the python code using user's language`
            },
            'input_file_paths': {
                "type": "array",
                "description": "List of file paths from the project library to make available to Python. Each file is copied to /input/<baseFilename> in the Python sandbox. Your Python code must read from /input/<baseFilename> using the exact same filename. Example: input_file_paths=['/测试数据2.xlsx'] → Python reads pd.read_excel('/input/测试数据2.xlsx'). Omit this if analyzing the current spreadsheet (it is auto-saved to /input/data.xlsx).",
                "items": {
                    "type": "string",
                    "description": "File path from the project library (e.g. '/data/report.xlsx'). Do NOT use paths starting with /input/ — those are internal to the sandbox."
                },
                "default": []
            }
        },
        "required": ['code_chunks', 'explain', 'output_files']
    },
    func
} as unknown as ITool;
