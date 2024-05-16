import React, { useEffect, useState } from 'react';
import docApi from '@api/slide';
import { useTranslation } from 'react-i18next';
import { TextCursor, TextCursorInput } from 'lucide-react'
interface ISelectedTextProps {
    onSelect?: (text: string) => void;
}

export default function index(props: ISelectedTextProps) {
    const { onSelect } = props;
    const { t } = useTranslation();
    const [text, setText] = useState('');
    function init() {
        docApi.registSelectEvent((text: string) => {
            setText(text);
            onSelect?.(text);
        })
    }
    useEffect(() => {
        init()
    }, [])
    if (!text) {
        return (
            <div className='flex flex-row items-center h-6 pl-1 pr-2 w-auto m-1 text-sm bg-white border justify-start sm:w-auto rounded-full text-gray-500'>
                <TextCursorInput height={14} width={14} className='text-gray-500' />
                <span className='ml-1'>
                    {t('doc.no_text_selected')}
                </span>
            </div>
        )
    }

    return (
        // <div className='flex flex-row items-center text-sm p-1 text-gray-400 '>
        <div className='flex flex-row items-center h-6  pl-1 pr-2 w-auto m-1 text-sm bg-white border justify-start sm:w-auto rounded-full '>
            <TextCursorInput height={14} width={14} className='text-gray-500' />
            <div className='flex-1 ml-1 text-gray-500'>
                {text.length <= 8 && text}
                {text.length > 8 && text.slice(0, 4)}
                {text.length > 8 && <span className='text-gray-400'>...</span>}
                {text.length > 8 && text.slice(text.length - 4)}
            </div>
            <span>
                [{text.length}]
            </span>
        </div>
    )
}
