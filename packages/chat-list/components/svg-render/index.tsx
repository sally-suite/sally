import React, { useRef } from 'react';
import IconButton from 'chat-list/components/icon-button';
import { chatActions } from 'chat-list/store/chat-adapter';
import { useTranslation } from 'react-i18next';
import { Check, Copy, FileOutput } from 'lucide-react';
import { copyByClipboard, svgAsPng } from 'chat-list/utils';
import sheetApi from '@api/sheet';
import slideApi from '@api/slide';
import docApi from '@api/doc';

const SvgRenderer = React.memo(({ svg, className = '', style = {} }: { svg: string; className?: string; style?: React.CSSProperties }) => {

    const docType = chatActions.docType;
    const { t } = useTranslation();
    const [copyOk, setCopyOk] = React.useState(false);
    const svgRef = useRef<HTMLDivElement>(null)

    const onInsertCell = async () => {
        const ele = svgRef.current.childNodes[0] as SVGElement;
        const { data, width, height } = await svgAsPng(ele)
        // const width = 600;
        // const height = 400;
        if (docType === 'sheet') {
            await sheetApi.insertImage(data, width, height);
        } else if (docType === 'doc') {
            await docApi.insertImage(data, width, height);
        } else if (docType === 'slide') {
            await slideApi.insertImage(data, width, height);
        }
    }
    const onCopy = async () => {
        const ele = svgRef.current.childNodes[0] as SVGElement;
        const { data } = await svgAsPng(ele)
        await copyByClipboard(``, `<img src=${data}/>`);
        setCopyOk(true);
        setTimeout(() => {
            setCopyOk(false);
        }, 1000);
    }

    return (
        <div className='flex flex-col'>
            <div
                ref={svgRef}
                dangerouslySetInnerHTML={{
                    __html: svg
                }}
                className={`w-full overflow-auto ${className}`}
                style={style}
            />

            <div className='flex flex-row items-center my-1'>
                <IconButton
                    onClick={onCopy}
                    className=' w-auto px-1 py-3 mr-1'
                    icon={(
                        copyOk ? Check : Copy
                    )}
                >
                    {t('common.copy')}
                </IconButton>
                {
                    docType !== 'chat' && (
                        <IconButton
                            title={t('common.insert_to_doc')}
                            onClick={onInsertCell}
                            className=' w-auto mr-1 px-1 py-3 '
                            icon={FileOutput}
                        >
                            {t('common.insert')}
                        </IconButton>
                    )
                }
            </div>

        </div>

    );
});

SvgRenderer.displayName = 'SvgRenderer';


export default SvgRenderer;