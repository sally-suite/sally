import React, { useEffect, useRef, useState } from 'react';
import docApi from '@api/doc';
import { useTranslation } from 'react-i18next';
import { TextCursor, TextCursorInput, Mail, X } from 'lucide-react'
import useChatState from 'chat-list/hook/useChatState';
interface ISelectedTextProps {
    onSelect?: (text: string) => void;
}
let timer: NodeJS.Timeout = null;

export default function index(props: ISelectedTextProps) {
    const { onSelect } = props;
    const { t } = useTranslation();
    const [type, setType] = useState('text');
    const lastText = useRef({ text: '' });
    const { setDataContext, dataContext, messages, plugin } = useChatState();

    const onDeselect = async () => {
        await docApi.deselect();
        setDataContext('');
    }

    const updateContext = async () => {
        const selectedText = await docApi.getSelectedText();
        if (lastText.current.text === selectedText) {
            return;
        }
        lastText.current.text = selectedText;

        const data = selectedText;
        setDataContext(data);
    }

    function registEvent() {
        return docApi.registSelectEvent((text: string, type: 'text' | 'email') => {

            if (lastText.current.text === text) {
                return;
            }

            lastText.current.text = text;
            setType(type)
            setDataContext(text);
            onSelect?.(text);

        });

    }
    useEffect(() => {
        const unregist = registEvent();
        return () => {
            if (unregist) {
                unregist();
            }
        }
    }, [])

    useEffect(() => {
        if (messages.length == 0) {
            lastText.current.text = '';
            updateContext();
        }
    }, [messages])

    if (!dataContext) {
        return null;
    }

    return (
        // <div className='flex flex-row items-center text-sm p-1 text-gray-400 '>
        <div className='flex flex-row items-center h-6 mb-1 pl-1 pr-2 w-auto mx-1 text-sm bg-white border justify-start sm:w-auto rounded-sm '>
            {
                type == 'text' && <TextCursorInput height={14} width={14} className='text-gray-500' />
            }
            {
                type == 'email' && <Mail height={14} width={14} className='text-gray-500' />
            }
            <div className='flex-1 ml-1 text-gray-500 whitespace-nowrap overflow-hidden text-ellipsis'>
                {dataContext}
            </div>
            <span className='text-gray-500'>
                [{dataContext.length}]
            </span>
            <span className='cursor-pointer' onClick={onDeselect}>
                <X height={16} width={16} className='text-gray-500' />
            </span>
        </div>
    )
}