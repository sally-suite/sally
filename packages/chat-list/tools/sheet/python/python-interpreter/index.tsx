/* eslint-disable no-inner-declarations */
import { ChatState, ITool } from "chat-list/types/plugin";
import instruction from './instruction.md';
import { buildChatMessage, extractCodeFromMd } from "chat-list/utils";
import { createXlsxFile, prepareFolder, writeFile, runFunction, readFilesToData, convertFileToMark, updateFileToSheet, prepareFont, readFileToBase64, initEnv } from '../util';
import CardDownloadFile from 'chat-list/components/card-download-from-python';
import React from "react";
import sheetApi from '@api/sheet';
import slideApi from '@api/slide';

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
    file_names_in_script, 
    explain, 
    context,
    file_name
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
    file_names_in_script: string[], 
    explain: string, 
    context: ChatState,
    file_name?: string
}) => {
    console.log('output_files', file_names_in_script);
    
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

    // let wboutArrayBuffer
    // if (window.INPUT_EXCEL_FILE) {
    //     // 把 File 转成 ArrayBuffer
    //     const buffer = await window.INPUT_EXCEL_FILE.arrayBuffer();
    //     wboutArrayBuffer = new Uint8Array(buffer)
    // } else {
    //     wboutArrayBuffer = await createXlsxFile();
    // }

    const wboutArrayBuffer = await createXlsxFile();

    // Use the provided file name or default to 'data.xlsx'
    const inputFileName = file_name || 'data.xlsx';

    await prepareFolder(['/input'], false);
    await prepareFolder(['/output'], false);
    await writeFile(`/input/${inputFileName}`, wboutArrayBuffer);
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
    let summary = 'Script run completed';
    for (let i = 0; i < fileContents.length; i++) {
        const { type, content, data, path, name } = fileContents[i];
        // console.log(type, path, name);
        // if (!output_files.includes(`${name}.${type}`)) {
        //     continue;
        // }
        const exist = file_names_in_script?.some((fileName) => {
            if (fileName.startsWith('/output')) {
                if (fileName == path) {
                    return true;
                }
            } else {
                if (fileName == `${name}.${type}`) {
                    return true;
                }
            }
            return false;
        });
        if (!exist) {
            continue;
        }
        if (content) {
            const resMsg = buildChatMessage(`${content}`, 'text');
            appendMsg(resMsg);
        }
        if (type == 'pptx') {
            const data = await readFileToBase64(path, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
            // console.log('pptdata', data)
            await slideApi.insertSlidesFromBase64(data);
            summary += 'Generating presentation task completed!';
        } else if (type == 'xlsx') {
            // display a card to show download link
            // if (docType === 'sheet' && platform == 'google') {
            //     const files = await readFilesToData('/output', false);
            //     const downMsg = buildChatMessage(<CardDownloadFile files={files} />, 'card', 'assistant');
            //     appendMsg(downMsg);
            // } else {

            // }
            for await (const file of data) {
                const { name } = file;
                if (file?.data && file?.data.length > 0 && file?.data[0].length > 0) {
                    const n = await sheetApi.initSheet(name);
                    await sheetApi.setValues(file?.data || [], n);
                }
            }
            summary += `\n\nTask completed. Let the user check the new sheet I created, or click the insert button to insert the data into a new sheet, or download it from the Folder.`;
        } else {
            summary += `\n\nTask completed, result is:\n\n ${content}`;
        }
    }
    if (fileData.length > 0) {
        if (docType == 'chat') {
            setPreview({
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
    description: "Run Python to analyze your spreadsheet or do other works.",
    parameters: {
        "type": "object",
        "properties": {
            "active_sheet": {
                "type": "string",
                "description": "Active sheet name",
            },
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
            'file_names_in_script': {
                "type": "array",
                "description": "Files created by Python scripts",
                "items": {
                    "type": "string",
                    "description": "Output only file name, not include path"
                }
            },
            'explain': {
                "type": "string",
                "description": `Explain the python code using user's language`
            },
            'file_name': {
                "type": "string",
                "description": `The original file name of the Excel file. If provided, use this as the input file name in /input directory. If not provided, default to 'data.xlsx'.`
            }
        },
        "required": ["active_sheet", 'code_chunks', 'explain', 'file_names_in_script']
    },
    func
} as unknown as ITool;