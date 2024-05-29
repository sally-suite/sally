import React, { useEffect, useState } from 'react'
import CodeEditor from 'chat-list/components/code-editor/python';
import sheetApi from '@api/sheet'
import { getSheetInfo, getValues } from 'chat-list/service/sheet';
import { editFunction, createFunction, runScript } from './util';

import { initEnv } from 'chat-list/tools/sheet/python/util';
import { getSessionStore } from 'chat-list/local/session';
import Header from 'chat-list/components/header';
import { useNavigate } from 'react-router-dom'

export default function PythonEditor() {
    const [editorCode, setEditorCode] = useState(getSessionStore('python-code') || ''); // 初始化代码
    const [history, setHistory] = useState<any[]>([]);
    const navigate = useNavigate();
    const onCodeChange = (code: string) => {
        setEditorCode(code);
    };

    const onRun = async (code: string) => {
        await pushHistory();
        const result = await runScript(code);
        return result;
        // setExecutionResult(result);
    };
    const codeCompletion = async (code: string, input: string) => {
        // console.log(code, input)
        const sheetInfo = await getSheetInfo();
        if (!code) {
            return await createFunction(sheetInfo, input, code);
        } else {
            return await editFunction(sheetInfo, input);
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
        navigate('/')
    }
    useEffect(() => {
        initEnv()
    }, [])
    return (
        <div className='flex flex-col w-full h-screen'>
            <Header title='Python' onBack={onBack} />
            <CodeEditor
                autoRun={false}
                code={editorCode}
                onChange={onCodeChange}
                onRun={onRun}
                codeCompletion={codeCompletion}
                className='flex-1 h-auto overflow-auto'
                onUndo={onUndo}
            ></CodeEditor>
        </div>
    );
}
