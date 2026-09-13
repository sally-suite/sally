import React, { useEffect, useRef } from 'react';
import docApi from '@api/doc';
import { TextCursorInput, X } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
import InputContext from '../input-context';
interface ISelectedTextProps {
    onSelect?: (text: string) => void;
}

export default function index(props: ISelectedTextProps) {
    const { onSelect } = props;
    const { dataContextItems, mergeDataContextItems, removeDataContextItemByType, messages, fileList, setFileList } = useChatState();
    const lastText = useRef({ text: '' });

    const onDeselect = async () => {
        await docApi.deselect();
        removeDataContextItemByType?.('selected_text');
    };

    useEffect(() => {
        const unregist = docApi.registSelectEvent((text: string) => {
            const trimmed = (text || '').trim();
            if (lastText.current.text === trimmed) {
                return;
            }
            lastText.current.text = trimmed;
            if (trimmed) {
                mergeDataContextItems?.([{
                    type: 'selected_text',
                    data: trimmed,
                    hint: 'The user selected this text in the document.'
                }]);
                onSelect?.(trimmed);
            } else {
                // 选区为空（打字/光标移动/取消选择），清理已存在的选中内容
                removeDataContextItemByType?.('selected_text');
            }
        });
        return () => {
            unregist?.();
        };
    }, [fileList]);

    useEffect(() => {
        if (messages.length == 0) {
            lastText.current.text = '';
            removeDataContextItemByType?.('selected_text');
        }
    }, [messages]);

    // if (!selectedTextItem) {
    //     return null;
    // }

    return (
        <InputContext/>
    )
}