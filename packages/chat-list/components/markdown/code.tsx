import React, { useContext, useMemo, useState } from 'react'
import { Check, Copy, Edit, FileOutput, Play } from 'lucide-react';
import sheetApi from '@api/sheet';
import IconButton from 'chat-list/components/icon-button'
// import docApi from '@api/doc';
import { ChatContext } from 'chat-list/store/chatContext';
import sheetService from '@api/sheet';
import { buildChatMessage, copyByClipboard } from 'chat-list/utils';
import docApi from '@api/doc';

// import rehypeSanitize from 'rehype-sanitize'


export const Code = ({ children }: any) => {
    const script: string = children[0].props.children[0];
    const { setPlugin, plugins, docType, appendMsg } = useContext(ChatContext)
    const [copyOk, setCopyOk] = React.useState(false);
    const [running, setRunning] = useState(false);
    const isFunction = useMemo(() => {
        return script.includes('function') || script.includes('def');
    }, [script]);
    const onRun = async () => {
        try {
            setRunning(true);
            const result = await sheetService.runScript(script);
            if (result) {
                appendMsg(buildChatMessage(`Script run result:${JSON.stringify(result)}.`, 'text', 'assistant'))
            } else {
                appendMsg(buildChatMessage(`Script run finished.`, 'text', 'assistant'))
            }
        } catch (e) {
            if (e) {
                appendMsg(buildChatMessage(`Exception: ${e.message}`, 'text', 'assistant'))
            }
        } finally {
            setRunning(false);
        }
    }
    const onEdit = () => {
        // setValue(script);
        const plg = plugins.find(p => p.action == 'coder');
        plg.code = script;
        setPlugin(plg)
    }
    const onInsertCell = async () => {
        if (docType === 'sheet') {
            await sheetApi.insertText(script);
        } else {
            await docApi.insertText(script);
        }
    };
    const handleClick = async () => {

        // console.log(html)
        await copyByClipboard(script, `<pre>${script}</pre>`);
        setCopyOk(true);
        setTimeout(() => {
            setCopyOk(false);
        }, 1000);
    };

    // if (!copyCodeBtn) {
    //     return <pre className='bg-slate-700 p-1'>{children}</pre>;
    // }

    return (
        <div
            className="relative py-2 rounded"
            style={{
                width: 'auto',
                backgroundColor: '#ededed',
            }}
        >
            <pre className='bg-slate-700 p-1 rounded'>
                <code>
                    {children[0].props.children}
                </code>
            </pre>
            <div className='flex flex-row mt-1 '>
                {
                    isFunction && (
                        <>
                            <IconButton
                                loading={running}
                                title={`Run code`}
                                onClick={onRun}
                                className=' w-auto px-1 py-3 mr-1'
                                icon={Play}
                            >
                                {
                                    running && 'Running'
                                }
                                {
                                    !running && 'Run'
                                }
                            </IconButton>
                            <IconButton
                                title='Edit code'
                                onClick={onEdit}
                                className=' w-auto mr-1 px-1 py-3 '
                                icon={Edit}
                            >
                                Edit
                            </IconButton>
                        </>
                    )
                }

                <IconButton
                    title="Copy"
                    onClick={handleClick}
                    className=' w-auto px-1 py-3 mr-1'
                    icon={(
                        copyOk ? Check : Copy
                    )}
                >
                    Copy
                </IconButton>
                <IconButton
                    title={`Insert to ${docType === 'sheet' ? " Sheet" : "Doc"}`}
                    onClick={onInsertCell}
                    className=' w-auto mr-1 px-1 py-3 '
                    icon={FileOutput}
                >
                    Insert
                </IconButton>
            </div>
        </div>
    );
};

export default Code;