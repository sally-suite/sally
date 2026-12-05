import React, { useState } from 'react';
import { Check, Copy, Edit, Edit2, FileOutput } from 'lucide-react';
import IconButton from 'chat-list/components/icon-button';
import { useTranslation } from 'react-i18next';
import { copyByClipboard, openUrl, svgAsPng } from 'chat-list/utils';
import sheetApi from '@api/sheet';
import slideApi from '@api/slide';
import docApi from '@api/doc';
import { generateDrawioUrl } from 'chat-list/utils/drawio';

interface MermaidToolbarProps {
    svgContainer: React.RefObject<HTMLDivElement>;
    docType: string;
    script: string;
}

/**
 * Toolbar for Mermaid diagrams
 * Provides insert and copy diagram functionality
 */
export const MermaidToolbar: React.FC<MermaidToolbarProps> = ({
    script,
    svgContainer,
    docType,
}) => {
    const [copyOk, setCopyOk] = useState(false);
    const { t } = useTranslation();

    const insertToDoc = async () => {
        const svg = svgContainer.current?.childNodes[0] as SVGElement;
        if (!svg) return;

        const { data } = await svgAsPng(svg, 4);
        const rect = svg.getBoundingClientRect();
        const width = rect.width;
        const height = rect.height;

        if (docType === 'sheet') {
            await sheetApi.insertImage(data, width, height);
        } else if (docType === 'doc') {
            if (height > width * 1.5) {
                await docApi.insertImage(data, width, height);
            } else {
                await docApi.insertImage(data);
            }
        } else if (docType === 'slide') {
            await slideApi.insertImage(data, width, height);
        }
    };

    const copyDiagram = async () => {
        const svg = svgContainer.current?.childNodes[0] as SVGElement;
        if (!svg) return;

        const { data } = await svgAsPng(svg, 4);
        const html = `<img src="${data}"/>`;
        copyByClipboard(html, html);
        setCopyOk(true);
        setTimeout(() => {
            setCopyOk(false);
        }, 1000);
    };

    const editInDrawio = () => {
       const url = generateDrawioUrl(script, 'mermaid', {
            lightbox: false,
            dark: 'auto'
        });
        openUrl(url);
    }

    return (
        <div className="mt-4 flex items-center gap-2">
            {docType !== 'chat' && (
                <IconButton
                    onClick={insertToDoc}
                    className='w-auto mr-1 px-1 py-3'
                    icon={FileOutput}
                >
                    {t('common.insert')}
                </IconButton>
            )}
            {(docType === 'chat' || docType === 'side') && (
                <IconButton
                    onClick={copyDiagram}
                    className='w-auto px-1 py-3 mr-1'
                    icon={copyOk ? Check : Copy}
                >
                    {t('common.copy')}
                </IconButton>
            )}
            <IconButton
                onClick={editInDrawio}
                className='w-auto px-1 py-3 mr-1'
                icon={Edit2}
            >
                {t('common.edit')}
            </IconButton>
        </div>
    );
};
