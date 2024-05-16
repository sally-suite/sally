import React, { useEffect, useState } from 'react';
import docApi from '@api/doc';
import { useTranslation } from 'react-i18next';
import { TextCursor, TextCursorInput } from 'lucide-react'
interface ISelectedTextProps {
    onSelect?: (text: string) => void;
}
let timer: NodeJS.Timeout = null;
export default function index(props: ISelectedTextProps) {
    const { onSelect } = props;
    const { t } = useTranslation();
    const [text, setText] = useState('');
    const loopSelectedText = () => {
        timer = setTimeout(async () => {
            const text = await docApi.getSelectedText();
            setText(text)
            await loopSelectedText();
        }, 1000)
    }
    function init() {
        // docApi.registSelectEvent((text: string) => {
        //     setText(text);
        //     onSelect?.(text);
        // })
        // if (timer) {
        //     clearTimeout(timer);
        // }
        loopSelectedText();
    }
    useEffect(() => {
        init()
        return () => {
            if (timer) {
                clearTimeout(timer);
            }
        }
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
                {text.length <= 5 && text}
                {text.length > 5 && text.slice(0, 3)}
                {text.length > 5 && <span className='text-gray-400'>...</span>}
                {text.length > 5 && text.slice(text.length - 3)}
            </div>
            <span>
                [{text.length}]
            </span>
        </div>
    )
}
