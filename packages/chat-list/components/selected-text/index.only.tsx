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

    // const selectedTextItem = dataContextItems?.find(item => item.type === 'selected_text');
    // const textContent = selectedTextItem?.data ? String(selectedTextItem.data) : '';

    const updateContext = async () => {
        const selectedText = await docApi.getSelectedText();
        let data = '';
        if (selectedText?.trim()) {
            data += `${selectedText}`;
        }
        if (data) {
            mergeDataContextItems?.([{
                type: 'selected_text',
                data,
                hint: 'The user selected this text in the document.'
            }]);
        }
    };

    const onDeselect = async () => {
        await docApi.deselect();
        removeDataContextItemByType?.('selected_text');
    };

    useEffect(() => {
        const unregist = docApi.registSelectEvent((text: string) => {
            if (lastText.current.text === text) {
                return;
            }
            lastText.current.text = text;
            updateContext();
            onSelect?.(text);
        });
        return () => {
            unregist?.();
        };
    }, [fileList]);

    useEffect(() => {
        if (messages.length == 0) {
            lastText.current.text = '';
            updateContext();
        }
    }, [messages]);

    // if (!selectedTextItem) {
    //     return null;
    // }

    return (
        <InputContext/>
    )
}