import useChatState from 'chat-list/hook/useChatState';
import React, { useEffect, useRef, useState } from 'react';
import { cn } from 'chat-list/lib/utils';
import docApi from '@api/doc';
import slideApi from '@api/slide';
import { Button } from '../ui/button';
import html2canvas from 'html2canvas';
import MathLive from './math-live';
import { FileOutputIcon, PencilIcon, QuoteIcon, CopyIcon, CheckIcon } from 'lucide-react';
import temml from 'temml';

export default function Katex(props: any) {
    const { className, ...rest } = props;
    const { docType, mergeDataContextItems } = useChatState();
    const [showMenu, setShowMenu] = useState(false);
    const [latex, setLatex] = useState('');
    const [showEditor, setShowEditor] = useState(false);
    const [copied, setCopied] = useState(false);

    const containerRef = useRef(null);

    const onInsert = async () => {

        // 从containerRef的子节点中找到annotation节点
        const annotationNode = containerRef.current?.querySelector('annotation');
        const mark = annotationNode.textContent;
        await docApi.insertText(`$$${mark}$$`, {
            type: 'text',
            position: 'After'
        });
    };
    const onCopyMathML = async () => {
        try {
            const mathml = temml.renderToString(latex, { displayMode: true, xml: true });
            await navigator.clipboard.writeText(mathml);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch (error) {
            console.error('Copy MathML error:', error);
        }
    };

    const onQuote = async () => {
        const annotationNode = containerRef.current?.querySelector('annotation');
        const mark = annotationNode.textContent;
        mergeDataContextItems?.([{ type: 'selected_text', data: `$$${mark}$$`, hint: 'LaTeX formula context' }])
    }
    const onInsertSlide = async () => {
        const html = containerRef.current.querySelector('.katex-html');
        console.log(html);
        html2canvas(html).then(function (canvas) {
            // 将canvas转换为图像并显示
            // const img = document.createElement('img');
            const base64 = canvas.toDataURL();
            console.log(base64);
            // document.getElementById('image-container').appendChild(img);
            slideApi.insertImage(base64);
        });
    };
    const onMouseEnter = () => {
        console.log(docType)
        console.log('onMouseEnter')
        setShowMenu(true);
    };
    const onMouseLeave = () => {
        setShowMenu(false);
    };
    const isDisplay = props.className === 'katex-display';
    useEffect(() => {
        const annotationNode = containerRef.current?.querySelector('annotation');
        if (annotationNode) {
            setLatex(annotationNode.textContent);
        }
    }, []);
    if (isDisplay) {
        return (
            <span ref={containerRef}
                className={
                    cn(className, 'relative')
                }
                {...rest}
                onMouseEnter={onMouseEnter}
                onMouseLeave={onMouseLeave}>
                {props.children}
                {
                    (docType === 'doc' && showMenu) &&
                    (
                        <div className=' absolute top-0 right-0 space-x-[2px] flex flex-row items-center'>
                            <Button
                                onClick={onInsert}
                                variant='secondary'
                                className='rounded p-0 text-sm font-normal  w-6 h-6 flex-shrink-0 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 dark:text-gray-200'
                            >
                                <FileOutputIcon className='w-3 h-3' />
                            </Button>
                            <Button
                                onClick={onCopyMathML}
                                variant='secondary'
                                className='rounded p-0 text-sm font-normal  w-6 h-6 flex-shrink-0 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 dark:text-gray-200'
                                title='Copy MathML'
                            >
                                {copied ? <CheckIcon className='w-3 h-3 text-green-500' /> : <CopyIcon className='w-3 h-3' />}
                            </Button>
                            <Button
                                onClick={onQuote}
                                variant='secondary'
                                className='rounded p-0 text-sm font-normal  w-6 h-6 flex-shrink-0 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 dark:text-gray-200'
                            >
                                <QuoteIcon className='w-3 h-3' />
                            </Button>
                            <Button
                                onClick={() => setShowEditor(!showEditor)}
                                variant='secondary'
                                className='rounded p-0 text-sm font-normal  w-6 h-6 flex-shrink-0 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 dark:text-gray-200'
                            >
                                <PencilIcon className='w-3 h-3' />
                            </Button>
                        </div>

                    )
                }
                {
                    docType === 'slide' && showMenu && (
                        <div className=' absolute top-0 right-0 space-x-[2px] flex flex-row items-center'>
                            {/* <Button
                                onClick={onInsertSlide}
                                variant='secondary'
                                className='rounded p-0 text-sm font-normal absolute top-0 right-0 w-6 h-6 flex-shrink-0 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 dark:text-gray-200'
                            >
                                <FileOutputIcon className='w-3 h-3' />
                            </Button> */}
                            {/* <Button
                                onClick={onInsert}
                                variant='secondary'
                                className='rounded p-0 text-sm font-normal  w-6 h-6 flex-shrink-0 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 dark:text-gray-200'
                            >
                                <FileOutputIcon className='w-3 h-3' />
                            </Button> */}
                            <Button
                                onClick={onCopyMathML}
                                variant='secondary'
                                className='rounded p-0 text-sm font-normal  w-6 h-6 flex-shrink-0 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 dark:text-gray-200'
                                title='Copy MathML'
                            >
                                {copied ? <CheckIcon className='w-3 h-3 text-green-500' /> : <CopyIcon className='w-3 h-3' />}
                            </Button>
                            <Button
                                onClick={onQuote}
                                variant='secondary'
                                className='rounded p-0 text-sm font-normal  w-6 h-6 flex-shrink-0 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 dark:text-gray-200'
                            >
                                <QuoteIcon className='w-3 h-3' />
                            </Button>
                            <Button
                                onClick={() => setShowEditor(!showEditor)}
                                variant='secondary'
                                className='rounded p-0 text-sm font-normal  w-6 h-6 flex-shrink-0 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 dark:text-gray-200'
                            >
                                <PencilIcon className='w-3 h-3' />
                            </Button>
                        </div>
                    )
                }
                {/* {
                    (docType === 'doc' && isDisplay && showEditor) && (
                        <MathLive initialValue={latex} onClose={() => {
                            setShowEditor(false);
                        }} ></MathLive>
                    )
                } */}
                <MathLive open={showEditor} onOpenChange={setShowEditor} initialValue={latex} ></MathLive>
            </span>
        );
    }
    return (
        <span ref={containerRef}
            className={
                cn(className, 'inline-block')
            }
            {...rest}
        >
            {props.children}
        </span>
    )
}
