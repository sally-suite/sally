import React, { useMemo, useRef, useState } from 'react'
import IconButton from '../icon-button';
import { FileOutput, LineChart } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
import sheetApi from '@api/sheet';
import docApi from '@api/doc';
import { useTranslation } from 'react-i18next';

export default function Image(props: any) {
    const { docType, plugins, setPlugin, setMode } = useChatState();
    const image = useRef(null);
    const [hover, setHover] = useState(false)
    const { t } = useTranslation();

    const onInsertCell = async () => {
        const rect = (image.current as HTMLImageElement).getBoundingClientRect();
        const width = rect.width;
        const height = rect.height;
        const imageData = props.src;
        // if (imageData.startsWith('http')) {
        //     // const file = await base64ToFile(props.src, 'iamge.png');
        //     // imageData = await blobToBase64Image(file);
        // }
        if (docType === 'sheet') {
            await sheetApi.insertImage(imageData, width, height)
        } else {
            await docApi.insertImage(imageData, width, height)
        }
    };
    const onAnalyze = async () => {
        const plg = plugins.find(p => p.action === 'vision');
        if (plg) {
            plg['sourceImages'] = [props.src];
            setMode('custom');
            setPlugin(plg)
        }

    }

    const onMouseEnter = () => {
        setHover(true)
    }
    const onMouseLeave = () => {
        setHover(false)
    }
    const insertTitle = useMemo(() => {
        let tip = '';
        if (docType === 'doc') {
            tip = t('common.insert_to_doc');
        } else if (docType == 'sheet') {
            tip = t('common.insert_to_sheet');
        }
        return tip;
    }, [])

    if (docType === 'chat') {
        return <img ref={image} className='rounded' {...props} />
    }

    if (docType === 'doc') {

        return (
            <div className='relative' onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
                <img ref={image} className='rounded' {...props} />
                {
                    hover && (
                        <div className="inline-block text-sm justify-start absolute bottom-1 right-1">
                            <IconButton
                                title={t('common.insert_to_doc')}
                                onClick={onInsertCell}
                                icon={FileOutput}
                                className=' w-auto ml-0 px-1 py-3 '
                            >
                                {t('common.insert')}
                            </IconButton>
                        </div>
                    )
                }

            </div >
        )
    }
    return (
        <div className='relative' onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
            <img ref={image} className='rounded' {...props} />
            {
                hover && (
                    <div className="inline-block text-sm justify-start absolute bottom-1 right-1 space-x-1">
                        <IconButton
                            title={insertTitle}
                            onClick={onInsertCell}
                            icon={FileOutput}
                            className=' w-auto ml-0 px-1 py-3 '
                        >
                            {t('common.insert')}
                        </IconButton>
                        <IconButton
                            title={t('common.analyze_by_vision', `Analyze by Vision`)}
                            onClick={onAnalyze}
                            icon={LineChart}
                            className=' w-auto ml-0 px-1 py-3 '
                        >
                            {t('common.analyze')}
                        </IconButton>
                    </div>
                )
            }

        </div>
    )
}
