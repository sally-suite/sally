import React, { useEffect, useState } from 'react'
import CodeEditorPc from 'chat-list/components/code-editor/python-pc';
import CodeEditor from 'chat-list/components/code-editor/python';
import sheetApi from '@api/sheet'
import { getSheetInfo, getValues } from 'chat-list/service/sheet';
import { editFunction, createFunction } from './util';
import { runScript } from 'chat-list/tools/sheet/python/util';

import { initEnv } from 'chat-list/tools/sheet/python/util';
import { getSessionStore } from 'chat-list/local/session';
import Header from 'chat-list/components/header';
import { useNavigate } from 'react-router-dom'
import { isMobile } from 'chat-list/utils';

const mobile = isMobile();

export default function PythonEditor() {
    const [editorCode, setEditorCode] = useState(getSessionStore('python-code') || ''); // 初始化代码
    const [history, setHistory] = useState<any[]>([]);
    const navigate = useNavigate();
    const onCodeChange = (code: string) => {
        setEditorCode(code);
    };

    const onRun = async (code: string) => {
        // await pushHistory();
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
        navigate(-1);
    }
    useEffect(() => {
        initEnv()
    }, [])

    return (
        <div className='flex flex-col w-full h-screen'>
            <Header title='Python' onBack={onBack} />
            {
                mobile && (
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
            {
                !mobile && (
                    <CodeEditorPc
                        autoRun={false}
                        code={editorCode}
                        onChange={onCodeChange}
                        onRun={onRun}
                        codeCompletion={codeCompletion}
                        className='flex-1 h-auto overflow-auto'
                        onUndo={onUndo}
                    ></CodeEditorPc>
                )
            }
        </div>
    );
}
