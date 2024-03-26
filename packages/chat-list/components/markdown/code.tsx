import React, { useContext, useEffect, useMemo, useState } from 'react'
import { Check, Copy, Edit, FileOutput, Play } from 'lucide-react';
import sheetApi from '@api/sheet';
import IconButton from 'chat-list/components/icon-button'
// import docApi from '@api/doc';
import { ChatContext } from 'chat-list/store/chatContext';
import sheetService from '@api/sheet';
import { buildChatMessage, copyByClipboard } from 'chat-list/utils';
import docApi from '@api/doc';

// import rehypeSanitize from 'rehype-sanitize'


export const Code = (props: any) => {
    const { children, } = props;
    const codeProps = children[0].props;
    const script: string = codeProps.children[0];
    // const codeClass = codeProps.className;
    // const match = /language-(\w+)/.exec(codeClass || '')
    // const language = match ? match[1] : '';

    const { setPlugin, plugins, docType, appendMsg, status } = useContext(ChatContext)
    const [copyOk, setCopyOk] = React.useState(false);
    const [running, setRunning] = useState(false);
    const [language, setLanguage] = useState('javascript')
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
        //通过正则，判断script的语言类型,是JavaScript，还是python
        // const language = script.match(/^#!.*?\s(.*?)$/m);
        // const languageType = language ? language[1] : 'javascript';
        let target = '';
        if (!language || language === 'javascript') {
            target = 'coder';
        } else if (language === 'python') {
            target = 'python'
        }
        const plg = plugins.find(p => p.action == target);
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
    const init = () => {
        const { children, } = props;
        const codeProps = children[0].props;
        const codeClass = codeProps.className;
        const match = /language-(\w+)/.exec(codeClass || '')
        const language = match ? match[1] : '';
        setLanguage(language);
    }
    useEffect(() => {
        init();
    }, [])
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
                                disabled={status === 'processing'}
                                loading={running}
                                title={status === 'processing' ? "Processing" : `Run code`}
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