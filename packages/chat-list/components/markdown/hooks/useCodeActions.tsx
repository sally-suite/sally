import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { copyByClipboard } from 'chat-list/utils';
import { setSessionStore } from 'chat-list/local/session';
import { runFunction } from 'chat-list/tools/sheet/python/util';
import { useActiveRunStatus } from 'chat-list/store/chat-core/run-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import sheetApi from '@api/sheet';
import slideApi from '@api/slide';
import docApi from '@api/doc';
import { buildChatMessage } from 'chat-list/utils';


/**
 * Shared hook for common code block actions
 * Handles copy, insert, run, and edit operations
 */
export const useCodeActions = (script: string, language: string) => {
    const [copyOk, setCopyOk] = useState(false);
    const [running, setRunning] = useState(false);
    const docType = chatActions.docType;
    const appendMsg = chatActions.appendMsg;
    const setPreview = chatActions.setPreview;
    const { status } = useActiveRunStatus();
    const navigate = useNavigate();

    /**
     * Copy code to clipboard
     */
    const handleCopy = async () => {
        await copyByClipboard(script, `<pre>${script}</pre>`);
        setCopyOk(true);
        setTimeout(() => {
            setCopyOk(false);
        }, 1000);
    };

    /**
     * Insert code into current document
     */
    const handleInsert = async () => {
        if (docType === 'sheet') {
            await sheetApi.insertText(script);
        } else if (docType === 'doc') {
            await docApi.insertText(script);
        } else if (docType === 'slide') {
            await slideApi.insertText(script);
        } else {
            await docApi.insertText(script, { type: 'text' });
        }
    };

    /**
     * Run executable code (JavaScript or Python)
     */
    const handleRun = async () => {
        try {
            setRunning(true);

            let result;
            if (language === 'python') {
                result = await runFunction(script, 'main');
            } else {
                if (docType === 'sheet') {
                    result = await sheetApi.runScript(script, language);
                } else if (docType === 'doc') {
                    result = await docApi.runScript(script);
                }
            }

            if (result) {
                appendMsg(buildChatMessage(`Script run result:${JSON.stringify(result)}.`, 'text', 'assistant'));
            } else {
                appendMsg(buildChatMessage(`Script run finished.`, 'text', 'assistant'));
            }
        } catch (e: any) {
            if (e) {
                appendMsg(buildChatMessage(`Exception: ${e.message}`, 'text', 'assistant'));
            }
        } finally {
            setRunning(false);
        }
    };

    /**
     * Edit code in dedicated editor
     */
    const handleEdit = () => {
        let target = language;
        if (!language || language === 'javascript') {
            target = 'javascript';
        } else if (language === 'python') {
            target = 'python';
        }

        // Web page show preview
        if (docType === 'chat') {
            if (target === 'python') {
                const CodePreview = require('chat-list/components/code-preview').default;
                setPreview({
                    title: 'Python',
                    component: <CodePreview key={script} code={script} />
                });
            }
            return;
        }

        if (target === 'python') {
            setSessionStore('python-code', script);
            navigate('/python-editor');
            return;
        } else if (target === 'javascript' || target === 'csharp' || target === 'vba') {
            setSessionStore('javascript-code', script);
            navigate('/javascript-editor');
            return;
        }
    };

    return {
        copyOk,
        running,
        handleCopy,
        handleInsert,
        handleRun,
        handleEdit,
        docType,
        status,
    };
};
