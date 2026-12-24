import React, { useMemo, useRef, useState } from 'react';
import IconButton from '../icon-button';
import { Download, FileOutput, LineChart, Quote } from 'lucide-react';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import sheetApi from '@api/sheet';
import docApi from '@api/doc';
import { useTranslation } from 'react-i18next';
import { base64ToFile, downloadImage, proxyImage } from 'chat-list/utils';
import Loading from '../loading';
import slideApi from '@api/slide';
import { fail } from 'chat-list/components/ui/use-toast';

const imageCache = new Map<string, string>();

export default function Image(props: any) {
    const { src, ...rest } = props;
    const docType = chatActions.docType;
    const plugins = useAgentStore((s) => s.plugins);
    const setFileList = chatActions.setFileList;
    const mergeDataContextItems = chatActions.mergeDataContextItems;
    const image = useRef(null);
    const [loading, setLoading] = useState(true);
    const [hover, setHover] = useState(false);
    const [error, setError] = useState('');
    const [hasVision] = useState(plugins.some(p => p.action === 'vision'));
    const [imageSrc, setImageSrc] = useState<string>(() => {
        return imageCache.get(src) || src;
    });
    const hasTriedProxy = useRef(false);
    const { t } = useTranslation();


    const onInsertCell = async () => {
        const rect = (image.current as HTMLImageElement).getBoundingClientRect();
        const width = rect.width;
        const height = rect.height;
        const imageUrl = props.src;
        let imageData = imageUrl;
        try {
            if (imageUrl.startsWith('http')) {
                try {
                    // const file = await base64ToFile(props.src, 'iamge.png');
                    const result = await proxyImage(props.src);
                    imageData = result || props.src;
                } catch (e) {
                    imageData = props.src;
                }
            }
            const minWidth = 500;
            const maxWidth = 600;
            const maxHeight = 600;
            let tarWidth = width;
            let tarHeight = height;

            if (tarWidth < minWidth) {
                const scale = minWidth / tarWidth;
                tarWidth = minWidth;
                tarHeight = tarHeight * scale;
            }

            if (tarWidth > maxWidth) {
                const scale = maxWidth / tarWidth;
                tarWidth = maxWidth;
                tarHeight = tarHeight * scale;
            }

            if (tarHeight > maxHeight) {
                const scale = maxHeight / tarHeight;
                tarHeight = maxHeight;
                tarWidth = tarWidth * scale;
            }

            if (docType === 'sheet') {
                await sheetApi.insertImage(imageData, tarWidth, tarHeight);
            } else if (docType === 'doc') {
                await docApi.insertImage(imageData, tarWidth, tarHeight);
            } else if (docType === 'slide') {
                await slideApi.insertImage(imageData, tarWidth, tarHeight);
            } else if (docType == 'side') {
                await docApi.insertImage(imageData, tarWidth, tarHeight);
            }
        } catch (e) {
            fail('Sorry, insert failed. You can try copying the image to this document.');
        }

    };
    const onQuote = async () => {
       
        let imageData = props.src;
        if(docType=='chat'){
            mergeDataContextItems?.([{ type: 'selected_text', data: decodeURIComponent(props.src), hint: 'Image source context' }]);
            return;
        }
        if (props.src.startsWith('http')) {
            try {
                const result = await proxyImage(props.src);
                imageData = result || props.src;
            } catch (e) {
                imageData = props.src;
            }
        }
        const file = await base64ToFile(imageData, 'image.png');
        setFileList([file]);

    };
    const onDownload = async () => {
        // download the image
        if (!imageSrc) {
            return;
        }

        await downloadImage(imageSrc);
    }

    const loadImage = async () => {
        debugger;
        console.log('loadImage', props.src);
        if (hasTriedProxy.current) {
            setError('Image loading failed');
            return;
        }
        hasTriedProxy.current = true;
        const src = props.src;
        debugger;
        try {
            debugger;
            const result = await proxyImage(src);
            if (result) {
                imageCache.set(src, result);
                setImageSrc(result);
            } else {
                setError('Image loading failed');
            }
            setLoading(false);
        } catch (e: any) {
            setError(e?.message || 'Image loading failed');
            setLoading(false);
        }
    };
    const onMouseEnter = () => {
        setHover(true);
    };
    const onMouseLeave = () => {
        setHover(false);
    };
    const onError = () => {

        // setError(e.message)
        loadImage();
        // setLoading(false)
    };
    const insertTitle = useMemo(() => {
        let tip = '';
        if (docType === 'doc') {
            tip = t('common.insert_to_doc');
        } else if (docType == 'sheet') {
            tip = t('common.insert_to_sheet');
        }
        return tip;
    }, []);


    if (error) {
        return null;
    }

    if (docType === 'chat' || docType === 'side') {
        return (
            <div className='relative' onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
                {/* {
                    loading && (
                        <Loading className='h-20' />
                    )
                } */}
                <img ref={image} src={imageSrc} className='rounded' onError={onError} onLoad={() => setLoading(false)} {...rest} />
                {
                    error && (
                        <p>
                            {error}
                        </p>
                    )
                }
                {
                    hover && (
                        <div className="inline-flex flex-row text-sm justify-start absolute top-1 right-1 space-x-1">
                            <IconButton
                                title={t('common.analyze_by_vision', `Analyze by Vision`)}
                                onClick={onDownload}
                                icon={Download}
                                className=' w-auto ml-0 px-1 py-3 border-none '
                            >
                                {/* {t('common.analyze')} */}
                            </IconButton>
                            <IconButton
                                title={t('common.analyze_by_vision', `Analyze by Vision`)}
                                onClick={onQuote}
                                icon={Quote}
                                className=' w-auto ml-0 px-1 py-3 border-none '
                            >
                                {/* {t('common.analyze')} */}
                            </IconButton>
                        </div>
                    )
                }
            </div>
        );
    }

    if (docType === 'doc') {

        return (
            <div className='relative' onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
                {/* {
                    loading && (
                        <Loading className='h-20' />
                    )
                } */}
                <img ref={image} src={imageSrc} className='rounded' onError={onError} onLoad={() => setLoading(false)} {...rest} />
                {
                    error && (
                        <p>
                            {error}
                        </p>
                    )
                }
                {
                    hover && (
                        <div className="inline-flex flex-row text-sm justify-start absolute top-1 right-1 space-x-1">
                            <IconButton
                                title={t('common.insert_to_doc')}
                                onClick={onInsertCell}
                                icon={FileOutput}
                                className=' w-auto ml-0 px-1 py-3 border-none '
                            >
                                {/* {t('common.insert')} */}
                            </IconButton>
                            <IconButton
                                title={t('common.analyze_by_vision', `Analyze by Vision`)}
                                onClick={onQuote}
                                icon={Quote}
                                className=' w-auto ml-0 px-1 py-3 border-none '
                            >
                                {/* {t('common.analyze')} */}
                            </IconButton>
                        </div>
                    )
                }

            </div >
        );
    }
    return (
        <div className='relative' onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
            {/* {
                loading && (
                    <Loading className='h-20' />
                )
            } */}
            <img ref={image} src={imageSrc} className='rounded' onError={onError} onLoad={() => setLoading(false)} {...rest} />
            {
                error && (
                    <p>
                        {error}
                    </p>
                )
            }
            {
                hover && (
                    <div className="inline-flex flex-row text-sm justify-start absolute top-1 right-1 space-x-1">
                        <IconButton
                            title={insertTitle}
                            onClick={onInsertCell}
                            icon={FileOutput}
                            className=' w-auto ml-0 px-1 py-3 border-none '
                        >
                            {/* {t('common.insert')} */}
                        </IconButton>
                        <IconButton
                            title={t('common.analyze_by_vision', `Analyze by Vision`)}
                            onClick={onQuote}
                            icon={Quote}
                            className=' w-auto ml-0 px-1 py-3 border-none '
                        >
                            {/* {t('common.analyze')} */}
                        </IconButton>
                    </div>
                )
            }

        </div>
    );
}
