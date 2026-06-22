import React, { useEffect, useRef, useState } from 'react';
import docApi from '@api/doc';
import { Loader2, RefreshCw, TextCursorInput, X } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
import Loading from '../loading';
import { cn } from 'chat-list/lib/utils';
interface ISelectedTextProps {
    onSelect?: (text: string) => void;
}
let timer: any;
export default function index(props: ISelectedTextProps) {
    // const { onSelect } = props;
    // const { t } = useTranslation();
    const lastText = useRef({ text: '' });
    const { setDataContext, dataContext, messages } = useChatState();
    // const [text, setText] = useState('');
    const [loading, setLoading] = useState(false);

    const updateContext = async () => {
        setLoading(true)
        const selectedText = await docApi.getSelectedText();
        if (lastText.current.text === selectedText) {
            setLoading(false);
            return;
        }
        lastText.current.text = selectedText;

        let data = '';
        if (selectedText) {
            data += `${selectedText}`;
        }
        // setText(selectedText);
        setDataContext(data);
        setLoading(false);
    };
    const loopSelectedText = () => {
        timer = setTimeout(async () => {
            updateContext();
            await loopSelectedText();
        }, 1000);

        return timer;
    };
    const onDeselect = async () => {
        setDataContext('');
    };

    // useEffect(() => {
    //     loopSelectedText();
    //     return () => {
    //         if (timer) {
    //             clearTimeout(timer);
    //         }
    //     };
    // }, []);

    useEffect(() => {
        if (messages.length == 0) {
            lastText.current.text = '';
            updateContext();
        }
    }, [messages]);

    useEffect(() => {
        // 设置焦点事件监听器
        window.addEventListener('focus', updateContext);

        // 清理函数，在组件卸载时移除监听器
        return () => {
            window.removeEventListener('focus', updateContext);
        };
    }, []); // 空依赖数组意味着只在组件挂载和卸载时执行

    if (!dataContext) {
        return null;
    }

    return (
        // <div className='flex flex-row items-center text-sm p-1 text-gray-400 '>
        <div className='flex flex-row items-center h-6 mb-1 px-1 w-auto text-sm bg-white dark:bg-black border-b dark:border-slate-700 justify-start sm:w-auto  rounded-t-sm '>
            <TextCursorInput height={14} width={14} className='text-gray-500 dark:text-slate-400' />
            <div className='flex-1 ml-1 text-gray-500 dark:text-slate-400 whitespace-nowrap overflow-hidden text-ellipsis'>
                {dataContext}
            </div>
            <span className='text-gray-500 dark:text-slate-400'>
                [{dataContext.length}]
            </span>
            <span className={cn(
                'border-none cursor-pointer mx-1',
                loading ? " text-gray-300 dark:text-slate-700" : "dark:text-slate-400"
            )}
                onClick={() => {
                    lastText.current.text = '';
                    updateContext()
                }}
            >
                <RefreshCw className={cn(
                    'h-4 w-4',
                    loading ? "rotate" : ""
                )} />
            </span>
            <span className='cursor-pointer' onClick={onDeselect}>
                <X height={16} width={16} className='text-gray-500 dark:text-slate-400' />
            </span>
        </div>
    );
}
