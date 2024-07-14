import React, { useEffect, useState } from 'react'
import CodeEditor from 'chat-list/components/code-editor/python';
import sheetApi from '@api/sheet'
import { getSheetInfo, getValues } from 'chat-list/service/sheet';
import { editFunction, createFunction, } from './util';
import { runScript } from 'chat-list/tools/sheet/python/util';
import { createXlsxFile, initEnv, prepareFolder, writeFile } from 'chat-list/tools/sheet/python/util';
import { getSessionStore } from 'chat-list/local/session';
// import Header from 'chat-list/components/header';
// import { useNavigate } from 'react-router-dom'

export default function PythonEditor() {
    const [editorCode, setEditorCode] = useState(getSessionStore('python-code') || ''); // 初始化代码
    const [message, setMessage] = useState('');
    const [loading, setLoading] = useState(true);
    const [history, setHistory] = useState<any[]>([]);
    const onCodeChange = (code: string) => {
        setEditorCode(code);
    };

    const onRun = async (code: string) => {
        // await pushHistory();
        await initData();
        const result = await runScript(code);
        return result;
        // setExecutionResult(result);
    };
    const codeCompletion = async (code: string, input: string) => {
        // console.log(code, input)
        const sheetInfo = await getSheetInfo();
        if (!code) {
            return await createFunction(sheetInfo, input);
        } else {
            return await editFunction(sheetInfo, input, code);
        }

    };
    const onUndo = async () => {
        if (history.length === 0) {
            return;
        }
        const data = history[history.length - 1];
        await sheetApi.setValues(data);
        const newHistory = history.slice(0, history.length - 1);
        setHistory(newHistory);
        // console.log('undo')
    }
    const pushHistory = async () => {
        const values = await getValues();
        setHistory(history.concat([values]));
    }
    const onBack = () => {
        // navigate to back
        // navigate(-1);
    }
    const initData = async () => {
        let wboutArrayBuffer

        if (window.INPUT_EXCEL_FILE) {
            // 把 File 转成 ArrayBuffer
            const buffer = await window.INPUT_EXCEL_FILE.arrayBuffer();
            wboutArrayBuffer = new Uint8Array(buffer)
        } else {
            wboutArrayBuffer = await createXlsxFile();
        }
        await prepareFolder(['/input', '/output'], true);
        await writeFile('/input/data.xlsx', wboutArrayBuffer);
    }
    const init = async () => {
        setLoading(true);
        setMessage('Initializing....');
        await initEnv()
        setMessage('Preparing data....');
        await initData();
        setLoading(false);
    }
    useEffect(() => {
        init();
    }, [])

    return (
        <div className='flex flex-col w-full h-screen '>
            {
                loading && (
                    <div className='flex-1 flex justify-center items-center text-base text-gray-500'>
                        {message}
                    </div>
                )
            }
            {
                !loading && (
                    <CodeEditor
                        autoRun={false}
                        code={editorCode}
                        onChange={onCodeChange}
                        onRun={onRun}
                        codeCompletion={codeCompletion}
                        className='flex-1 h-auto overflow-auto'
                        onUndo={onUndo}
                    ></CodeEditor>
                )
            }

        </div>
    );
}
