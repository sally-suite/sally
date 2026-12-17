import { chatActions } from 'chat-list/store/chat-adapter';
import React, { useEffect, useRef, useState } from 'react';
import { cn } from 'chat-list/lib/utils';
import docApi from '@api/doc';
import slideApi from '@api/slide';
import { Button } from '../ui/button';
import html2canvas from 'html2canvas';
import MathLive from './math-live';
import { FileOutputIcon, PencilIcon, QuoteIcon, CopyIcon, CheckIcon } from 'lucide-react';
import temml from 'temml';

export default function Mathjax(props: any) {
    const { className, ...rest } = props;
    const docType = chatActions.docType;
    const mergeDataContextItems = chatActions.mergeDataContextItems;
    const [showMenu, setShowMenu] = useState(false);
    const [latex, setLatex] = useState('');
    const [showEditor, setShowEditor] = useState(false);
    const [copied, setCopied] = useState(false);

    const containerRef = useRef(null);

    const onInsert = async () => {
        await docApi.insertText(`$$${latex}$$`, {
            type: 'text',
            position: 'After'
        });
    };

    const onQuote = async () => {
        mergeDataContextItems?.([{ type: 'selected_text', data: `$$${latex}$$`, hint: 'LaTeX formula context' }])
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

    const onInsertSlide = async () => {
        const mjxContainer = containerRef.current;
        if (!mjxContainer) return;
        html2canvas(mjxContainer).then(function (canvas) {
            const base64 = canvas.toDataURL();
            slideApi.insertImage(base64);
        });
    };

    const onMouseEnter = () => {
        setShowMenu(true);
    };

    const onMouseLeave = () => {
        setShowMenu(false);
    };

    // MathJax SVG output uses `display="true"` attribute for block math
    // and no display attribute (or display="false") for inline math
    const isDisplay = props['display'] === 'true' || props['data-display'] === 'true';

    useEffect(() => {
        // Extract LaTeX source from data-latex attribute injected by create-plugin.js
        const latexValue = props['data-latex'];
        if (latexValue) {
            setLatex(latexValue);
        }
    }, [props['data-latex']]);

    if (isDisplay) {
        return (
            <span ref={containerRef}
                className={
                    cn(className, 'relative flex justify-center w-full')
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
                                className='rounded p-0 text-sm font-normal  w-6 h-6 flex-shrink-0 border border-gray-300 dark:border-gray-600 bg-white dark:bg-muted dark:text-gray-200'
                            >
                                <FileOutputIcon className='w-3 h-3' />
                            </Button>
                            <Button
                                onClick={onCopyMathML}
                                variant='secondary'
                                className='rounded p-0 text-sm font-normal  w-6 h-6 flex-shrink-0 border border-gray-300 dark:border-gray-600 bg-white dark:bg-muted dark:text-gray-200'
                                title='Copy MathML'
                            >
                                {copied ? <CheckIcon className='w-3 h-3 ' /> : <CopyIcon className='w-3 h-3' />}
                            </Button>
                            <Button
                                onClick={onQuote}
                                variant='secondary'
                                className='rounded p-0 text-sm font-normal  w-6 h-6 flex-shrink-0 border border-gray-300 dark:border-gray-600 bg-white dark:bg-muted dark:text-gray-200'
                            >
                                <QuoteIcon className='w-3 h-3' />
                            </Button>
                            <Button
                                onClick={() => setShowEditor(!showEditor)}
                                variant='secondary'
                                className='rounded p-0 text-sm font-normal  w-6 h-6 flex-shrink-0 border border-gray-300 dark:border-gray-600 bg-white dark:bg-muted dark:text-gray-200'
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
                                className='rounded p-0 text-sm font-normal absolute top-0 right-0 w-6 h-6 flex-shrink-0 border border-gray-300 dark:border-gray-600 bg-white dark:bg-muted dark:text-gray-200'
                            >
                                <FileOutputIcon className='w-3 h-3' />
                            </Button> */}
                            <Button
                                onClick={onCopyMathML}
                                variant='secondary'
                                className='rounded p-0 text-sm font-normal  w-6 h-6 flex-shrink-0 border border-gray-300 dark:border-gray-600 bg-white dark:bg-muted dark:text-gray-200'
                                title='Copy MathML'
                            >
                                {copied ? <CheckIcon className='w-3 h-3 ' /> : <CopyIcon className='w-3 h-3' />}
                            </Button>
                            <Button
                                onClick={onQuote}
                                variant='secondary'
                                className='rounded p-0 text-sm font-normal  w-6 h-6 flex-shrink-0 border border-gray-300 dark:border-gray-600 bg-white dark:bg-muted dark:text-gray-200'
                            >
                                <QuoteIcon className='w-3 h-3' />
                            </Button>
                        </div>
                    )
                }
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