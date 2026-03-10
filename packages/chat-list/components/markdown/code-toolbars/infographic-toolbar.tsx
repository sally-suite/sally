import React, { useState } from 'react';
import { Check, Copy, Edit2, FileOutput } from 'lucide-react';
import IconButton from 'chat-list/components/icon-button';
import { useTranslation } from 'react-i18next';
import { copyByClipboard, openUrl, svgAsPng } from 'chat-list/utils';
import sheetApi from '@api/sheet';
import slideApi from '@api/slide';
import docApi from '@api/doc';
import { Infographic } from '@antv/infographic';
import pako from 'pako';

interface InfographicToolbarProps {
    containerRef: React.RefObject<HTMLDivElement>;
    infographicRef: React.RefObject<Infographic>;
    docType: string;
    dsl: string;
}

/**
 * Toolbar for Infographic diagrams
 * Provides insert and copy infographic functionality
 */
export const InfographicToolbar: React.FC<InfographicToolbarProps> = ({
    dsl,
    infographicRef,
    containerRef,
    docType,
}) => {
    const [copyOk, setCopyOk] = useState(false);
    const { t } = useTranslation();

    const insertToDoc = async () => {
        const svg = containerRef.current?.childNodes[0] as SVGElement;
        if (!svg) return;
        // 修改svg但是不影响原来的节点
        const svgCopy = svg.cloneNode(true) as SVGElement;
        // 修改svg下的所有的foreignobject的width，增大5%,返回新的svg
        const foreignObjects = svgCopy.querySelectorAll('foreignObject');
        foreignObjects.forEach((foreignObject) => {
            const width = foreignObject.getAttribute('width');
            const newWidth = parseFloat(width) * 1.02;
            foreignObject.setAttribute('width', newWidth.toString());
        });
        const { data } = await svgAsPng(svgCopy, 4);
        const rect = svg.getBoundingClientRect();
        const width = rect.width;
        const height = rect.height;

        // 把svg准成字符串
        // const svgString = svgCopy.outerHTML;
        // await slideApi.insertText(svgString, { type: 'svg' });

        // const svg2 = await infographicRef.current.toDataURL({
        //     type: 'svg'
        // })
        // console.log(svg2)
        // await slideApi.insertText(svg2, { type: 'svg' });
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
        // const data = await infographicRef.current.toDataURL({
        //     type: 'png'
        // });
        // if (docType === 'sheet') {
        //     await sheetApi.insertImage(data);
        // } else if (docType === 'doc') {
        //     // if (height > width * 1.5) {
        //     //     await docApi.insertImage(data, width, height);
        //     // } else {
        //     await docApi.insertImage(data);
        //     // }
        // } else if (docType === 'slide') {
        //     await slideApi.insertImage(data);
        // }
    };

    const copyInfographic = async () => {
        const svg = containerRef.current?.childNodes[0] as SVGElement;
        if (!svg) return;

        const { data } = await svgAsPng(svg, 4);
        const html = `<img src="${data}"/>`;
        copyByClipboard(html, html);
        setCopyOk(true);
        setTimeout(() => {
            setCopyOk(false);
        }, 1000);
    };

    const editInEditor = () => {
        const compressed = pako.deflate(dsl, { level: 9 });

        // Uint8Array → binary string → base64
        let binaryString = '';
        for (let i = 0; i < compressed.length; i++) {
            binaryString += String.fromCharCode(compressed[i]);
        }

        // 转成 base64url（替换 +→- /→_ 并去掉末尾 =）
        const base64url = btoa(binaryString)
            .replace(/\+/g, '-')
            .replace(/\//g, '_')
            .replace(/=+$/, '');

        const url = `https://infographic.antv.vision/editor?content=pako%3A${base64url}`;
        openUrl(url);
    };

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
                    onClick={copyInfographic}
                    className='w-auto px-1 py-3 mr-1'
                    icon={copyOk ? Check : Copy}
                >
                    {t('common.copy')}
                </IconButton>
            )}
            <IconButton
                onClick={editInEditor}
                className='w-auto px-1 py-3 mr-1'
                icon={Edit2}
            >
                {t('common.edit')}
            </IconButton>
        </div>
    );
};