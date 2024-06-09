import React, { useEffect, useState } from 'react';
import docApi from '@api/slide';
import { useTranslation } from 'react-i18next';
import { Loader2, Presentation, TextCursorInput, X, CheckCircle, Circle } from 'lucide-react'
import useChatState from 'chat-list/hook/useChatState';
interface ISelectedTextProps {
    onSelect?: (text: string) => void;
}
let timer: NodeJS.Timeout = null;
export default function index(props: ISelectedTextProps) {
    const { onSelect } = props;
    const { t } = useTranslation();
    const { dataContext, setDataContext, dataAsContext, setDataAsContext } = useChatState();
    const [slides, setSlides] = useState([])
    const [text, setText] = useState('');
    const [loading, setLoading] = useState(true);
    const loopSelectedText = () => {
        timer = setTimeout(async () => {
            if (!dataAsContext) {
                if (dataContext) {
                    setDataContext('')
                }
                return;
            }
            const selectedText = await docApi.getSelectedText();
            let data = '';
            setText(selectedText);
            if (selectedText) {
                data += `I HAVE SELECTED TEXT:\n\n"""\n${selectedText}\n"""`;
            } else {
                const selectSlides = await docApi.getSelectedSlides();
                const content = selectSlides.map((item) => {
                    return `PPT Slide[${item.num}]:\n\n${item.texts.join('\n')}`
                }).join('\n\n');
                data += `I HAVE SELECTED PPT SLIDES:\n\n${content}`;
                setSlides(selectSlides);
            }

            setDataContext(data);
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
    const onDeselect = async () => {
        // setDataContext('')
        if (dataAsContext) {
            setDataContext('')
        }
        setDataAsContext(!dataAsContext)
    }

    useEffect(() => {
        // init()
        return () => {
            if (timer) {
                clearTimeout(timer);
            }
        }
    }, [])
    if (!text) {
        return null;
    }
    return (
        // <div className='flex flex-row items-center text-sm p-1 text-gray-400 '>
        <div className='flex flex-row items-center h-6 mb-1 pl-1 pr-2 w-auto mx-1 text-sm bg-white border justify-start sm:w-auto rounded-sm '>
            {/* {
                loading && (
                    <Loader2 height={14} width={14} className='rotate text-gray-500' />
                )
            } */}
            {
                dataAsContext && text && (
                    <div className='flex-1 flex flex-row items-center overflow-hidden'>
                        <TextCursorInput height={14} width={14} className='text-gray-500' />
                        <div className='flex-1 ml-1 text-gray-500 whitespace-nowrap overflow-hidden text-ellipsis'>
                            {text}
                            {!text && (t('doc.no_text_selected'))}
                        </div>
                        <span className='text-gray-500'>
                            [{text.length}]
                        </span>
                    </div>
                )
            }
            {
                dataAsContext && !text && slides && slides.length > 0 && (
                    <div className='flex-1 flex flex-row items-center mr-1 overflow-hidden'>
                        <Presentation height={14} width={14} className='text-gray-500' />
                        <span className='flex-1 ml-1 text-gray-500 whitespace-nowrap overflow-hidden text-ellipsis'>
                            [ {slides.map(p => p.num).join(', ')} ]
                        </span>
                    </div>
                )
            }
            {
                !dataAsContext && (
                    <div className='flex-1 flex flex-row items-center mr-1 overflow-hidden'>
                        <Presentation height={14} width={14} className='text-gray-500' />
                        <span className='flex-1 ml-1 text-gray-500 whitespace-nowrap overflow-hidden text-ellipsis'>
                            No chat context
                        </span>
                    </div>
                )
            }
            <span className='cursor-pointer' >
                {
                    dataAsContext && <CheckCircle height={16} width={16} className='text-gray-500' onClick={onDeselect} />
                }
                {
                    !dataAsContext && <Circle height={16} width={16} className='text-gray-500' onClick={onDeselect} />
                }
            </span>
        </div>
    )
}
