import { ChatContext } from 'chat-list/store/chatContext'
import React, { useContext, useEffect, useRef, useState } from 'react'
import CodeEditor from 'chat-list/components/code-editor';
import { editFunction } from './edit';
import sheetApi from '@api/sheet'
import { getSheetInfo, getValues } from 'chat-list/service/sheet';

export default function CoderRender() {
    const { plugin } = useContext(ChatContext);
    const [editorCode, setEditorCode] = useState(plugin.code); // 初始化代码
    const [history, setHistory] = useState<any[]>([]);
    const onCodeChange = (code: string) => {
        setEditorCode(code);
    };

    const onRun = async (code: string) => {
        await pushHistory();
        const result = await sheetApi.runScript(code);
        return result;
        // setExecutionResult(result);
    };
    const codeCompletion = async (code: string, input: string) => {
        console.log(code, input)
        const sheetInfo = await getSheetInfo();
        return await editFunction(sheetInfo, input);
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

    return (
        <CodeEditor
            code={editorCode}
            onChange={onCodeChange}
            onRun={onRun}
            codeCompletion={codeCompletion}
            className='h-full'
            onUndo={onUndo}
        ></CodeEditor>
    );
}
