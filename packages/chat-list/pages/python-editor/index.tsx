import React, { useEffect, useState } from 'react';
import CodeEditorPc from 'chat-list/components/code-editor/python-pc';
import CodeEditor from 'chat-list/components/code-editor/python';
import sheetApi from '@api/sheet';
import { getSheetInfo } from 'chat-list/service/sheet';
import { editFunction, createFunction } from './util';
import { createXlsxFile, extractPackageNames, initEnv, pipInstall, prepareFolder, runScript, writeFile } from 'chat-list/tools/sheet/python/util';

import { getSessionStore } from 'chat-list/local/session';
import Header from 'chat-list/components/header';
import { useNavigate } from 'react-router-dom';
import { isMobile } from 'chat-list/utils';
import { useTranslation } from 'react-i18next';
import { cn } from 'chat-list/lib/utils';
import Loading from 'chat-list/components/loading';

const mobile = isMobile();

/**
 * Python 代码编辑器页面
 * 通过 /python-editor 路由进入，支持运行脚本、安装依赖与代码补全。
 */
export default function PythonEditor() {
    const [editorCode, setEditorCode] = useState(getSessionStore('python-code') || ''); // 初始化代码
    const [history, setHistory] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [message, setMessage] = useState('');
    const { t } = useTranslation(['coder']);


    const navigate = useNavigate();
    const onCodeChange = (code: string) => {
        setEditorCode(code);
    };

    const onRun = async (code: string) => {
        const script = code.trim();
        if (script.startsWith('!') || script.startsWith('pip')) {
            // 形如 "!pip install numpy" 的命令：提取包名并安装
            const packages = extractPackageNames(script);
            if (packages && packages.length > 0) {
                try {
                    await pipInstall(packages);
                    return `Install ${packages.join(', ')} successfully`;
                } catch (e) {
                    return e.message;
                }
            } else {
                return `No packages found in command.`;
            }
        }
        const result = await runScript(code);
        return result;
    };
    const codeCompletion = async (code = '', input: string) => {
        const sheetInfo = await getSheetInfo();
        if (!code.trim()) {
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
    };
    const onBack = () => {
        navigate(-1);
    };
    const initData = async () => {
        await prepareFolder(['/input', '/output'], true);

        const wboutArrayBuffer = await createXlsxFile();
        if (!wboutArrayBuffer) {
            return;
        }

        await writeFile('/input/data.xlsx', wboutArrayBuffer);
    };
    const init = async () => {
        setLoading(true);
        setMessage(t('init_python'));
        await initEnv();
        setMessage(t('prepare_data'));
        await initData();
        setLoading(false);
    };
    useEffect(() => {
        init();
    }, []);

    if (loading) {
        return (
            <div className={cn('flex flex-col items-center justify-center h-screen relative bg-white')}>
                <Loading className='h-8' />
                <span>
                    {message}
                </span>
            </div>
        );
    }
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
