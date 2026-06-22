import React, { useEffect, useRef } from 'react';
import docApi from '@api/doc';
import { TextCursorInput, X } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
import { base64ToFile, generateHashName } from 'chat-list/utils';
interface ISelectedTextProps {
    onSelect?: (text: string) => void;
}

export default function index(props: ISelectedTextProps) {
    const { onSelect } = props;
    // const { t } = useTranslation();
    const { setDataContext, dataContext, messages, fileList, setFileList } = useChatState();
    // const [text, setText] = useState('');
    const lastText = useRef({ text: '' });

    const updateContext = async () => {
        console.log('focus')
        const selectedText = await docApi.getSelectedText();
        // 判断是否是base64编码
        // if (selectedText && selectedText.startsWith('data:')) {
        //     // 如果是base64编码，
        //     const name = await generateHashName(selectedText);
        //     console.log(name)
        //     const file = await base64ToFile(selectedText, `${name}.png`, 'image/png');
        //     console.log(file.name)
        //     const list = fileList.filter((item) => item.name !== file.name);
        //     setFileList([...list, file]);
        //     setDataContext("");
        //     return;
        // }
        let data = '';
        if (selectedText?.trim()) {
            data += `${selectedText}`;
        }
        // setText(selectedText);
        if (data) {
            setDataContext(data);
        }
    };
    // function init() {
    //     docApi.registSelectEvent((text: string) => {
    //         if (lastText.current.text === text) {
    //             return;
    //         }
    //         lastText.current.text = text;
    //         // setText(text);
    //         updateContext();
    //         onSelect?.(text);
    //     });
    //     updateContext();
    // }

    const onDeselect = async () => {
        await docApi.deselect();
        setDataContext('');
    };

    // useEffect(() => {
    //     const unregist = docApi.registSelectEvent((text: string) => {
    //         if (lastText.current.text === text) {
    //             return;
    //         }
    //         lastText.current.text = text;
    //         // setText(text);
    //         // updateContext();
    //         setDataContext(text);
    //         onSelect?.(text);
    //     });
    //     return () => {
    //         unregist?.();
    //     };
    // }, [fileList]);

    useEffect(() => {
        if (messages.length == 0) {
            lastText.current.text = '';
            updateContext();
        }
    }, [messages]);

    useEffect(() => {
        // 设置焦点事件监听器
        document.addEventListener('mouseenter', updateContext);

        // 清理函数，在组件卸载时移除监听器
        return () => {
            document.removeEventListener('mouseenter', updateContext);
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
            <span className='cursor-pointer' onClick={onDeselect}>
                <X height={16} width={16} className='text-gray-500 dark:text-slate-400' />
            </span>
        </div>
    );
}
