import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronUp, Copy, FileOutput, Loader2, } from 'lucide-react';
import IconButton from 'chat-list/components/icon-button'

import { buildHtml, copyByClipboard, svgAsPng } from 'chat-list/utils';
import { insertText, replaceText } from 'chat-list/utils/writing';
import mermaid from 'mermaid';
import SvgRender from './svg-render';
import { useTranslation } from 'react-i18next';
import { cn } from 'chat-list/lib/utils';
import EChartRenderer from './echart-render';
import { useSelection } from '../store/useSelection';

// import rehypeSanitize from 'rehype-sanitize'
// import docApi from '@api/doc';
const MermaidTheme = [
    { name: 'neutral', color: '#808080' },  // 中性灰
    { name: 'base', color: '#F1E2C2' },    // 黑色
    { name: 'default', color: '#936FDA' }, // 白色
    { name: 'dark', color: '#000000' },    // 黑色
    { name: 'forest', color: '#13540C' },  // 森林绿
];

export const Code = React.memo((props: any) => {
    const { children, onInsert } = props;
    const { selectedRange } = useSelection();
    const codeProps = children[0].props;
    const script: string = codeProps.children[0];
    const language = useMemo(() => {
        const codeClass = codeProps.className;
        const match = /language-(\w+)/.exec(codeClass || '');
        const lng = match ? match[1] : '';
        return lng;
    }, [codeProps.className]);
    const [copyOk, setCopyOk] = React.useState(false);
    const [isGenerating, setIsGenerating] = useState(false);
    const [prevContent, setPrevContent] = useState(script);
    const [mermaidSvg, setMermaidSvg] = useState('');
    const svgContainer = useRef<HTMLDivElement>(null);
    const [theme, setTheme] = useState('neutral');
    const [expand, setExpand] = useState(true);
    const { t } = useTranslation(['side', 'base'])
    const isMermaid = language === 'mermaid';
    const isChart = language === 'echart';
    const isSvg = language === 'svg';


    const onInsertCell = async () => {
        // await docApi.insertText(script);
        const text = `\`\`\`${language}\n${script}\n\`\`\``;
        const html = await buildHtml(text, true)
        await insertText(selectedRange, html, 'html');
    };

    const onReplace = async () => {
        const text = `\`\`\`${language}\n${script}\n\`\`\``;
        const html = await buildHtml(text, true)
        await replaceText(selectedRange, html, 'html');
    }

    const onInsertImage = async () => {
        const svg = svgContainer.current.childNodes[0] as SVGElement;
        const { data } = await svgAsPng(svg, 4);

        onInsert?.(null, data);
    };

    const onInsertSvgImage = async (dataUrl: string) => {
        onInsert?.(null, dataUrl);
    }

    const copyDiagram = async () => {
        const svg = svgContainer.current.childNodes[0] as SVGElement;
        const { data } = await svgAsPng(svg, 4);
        const html = `<img src="${data}"/>`
        copyByClipboard(html, html);
        setCopyOk(true);
        setTimeout(() => {
            setCopyOk(false);
        }, 1000);
    }

    const handleClick = async () => {

        // console.log(html)
        await copyByClipboard(script, `<pre>${script}</pre>`);
        setCopyOk(true);
        setTimeout(() => {
            setCopyOk(false);
        }, 1000);
    };
    const toogleExpand = () => {
        setExpand(!expand);

    }


    const handleThemeChange = (value: string) => {
        setTheme(value);
    };
    // if (!copyCodeBtn) {
    //     return <pre className='bg-slate-700 p-1'>{children}</pre>;
    // }

    const renderMermaidToolbar = () => {
        if (!isMermaid) return null;

        return (
            <div className="mt-4 flex items-center gap-2">

                <IconButton
                    onClick={onInsertImage}
                    className=' w-auto mr-1 px-1 py-3 '
                    icon={FileOutput}
                >
                    {t('insert')}
                </IconButton>

                <IconButton
                    onClick={copyDiagram}
                    className=' w-auto px-1 py-3 mr-1'
                    icon={(
                        copyOk ? Check : Copy
                    )}
                >
                    {t('copy')}
                </IconButton>
                {
                    MermaidTheme.map(({ name, color }, i) => {
                        return (
                            <div key={i}
                                style={{
                                    backgroundColor: color
                                }}
                                className={cn(
                                    "w-5 h-5 rounded-full  cursor-pointer",
                                    theme === name && 'border-2 border-white'
                                )}
                                onClick={() => handleThemeChange(name)}
                            >

                            </div>
                        )
                    })
                }
            </div>
        );
    };
    const renderChart = () => {
        try {
            if (!script) {
                return null;
            }

            // 清理script内容，移除可能的代码块标记
            let cleanScript = script.trim();

            // 如果script以```开头，移除代码块标记
            if (cleanScript.startsWith('```')) {
                cleanScript = cleanScript.replace(/^```[\w]*\n?/, '').replace(/\n?```$/, '');
            }


            // 检查是否是函数格式

            // 直接作为对象处理
            if (!cleanScript.startsWith('{')) {
                cleanScript = '{' + cleanScript;
            }
            if (!cleanScript.endsWith('}')) {
                cleanScript = cleanScript + '}';
            }

            const chartConfig = JSON.parse(cleanScript);


            // 验证配置对象是否有效
            if (!chartConfig || typeof chartConfig !== 'object') {
                console.error('Invalid chart configuration');
                return null;
            }

            return (
                <EChartRenderer
                    config={chartConfig}
                    onInsert={onInsertSvgImage}
                />
            );

        } catch (error) {
            console.error('Error parsing chart config:', error);
            return null;
        }
    };
    const renderSvg = () => {
        try {
            if (!script) {
                return;
            }
            return (
                <SvgRender svg={script} onInsert={onInsertSvgImage}>
                </SvgRender>
            )
        } catch (error) {
            console.error('Error render svg:', error);
            return null;
        }
    }
    useEffect(() => {
        if (isGenerating) {
            return;
        }
        if (isMermaid && script) {
            const renderMermaid = async () => {
                try {
                    mermaid.initialize({
                        theme: theme,
                        startOnLoad: false,
                    });

                    const { svg } = await mermaid.render('mermaid-diagram', script);
                    setMermaidSvg(svg);
                } catch (error) {
                    console.error('Mermaid rendering error:', error);
                }
            };

            renderMermaid();
        }
    }, [script, theme, isMermaid, isGenerating]);

    useEffect(() => {
        if (script !== prevContent) {
            setIsGenerating(true);
            setPrevContent(script);
        } else {
            const timer = setTimeout(() => {
                setIsGenerating(false);
            }, 2000);
            return () => clearTimeout(timer);
        }
    }, [script, prevContent]);

    const renderTopbar = () => {
        return (
            <div className='flex flex-row '>
                <IconButton
                    // title={t('common.copy')}
                    onClick={handleClick}
                    className='h-5 w-5 ml-1b rounded-[4px] bg-transparent hover:bg-transparent text-slate-200'
                    icon={(
                        copyOk ? Check : Copy
                    )}
                >
                </IconButton>
            </div>
        );
    };
    const renderToolbar = () => {
        return (
            <div className='flex flex-row mt-1 '>
                <IconButton
                    onClick={onReplace}
                    className=' w-auto mr-1 px-1 py-3 '
                    icon={FileOutput}
                >
                    {t('replace')}
                </IconButton>
                <IconButton
                    onClick={onInsertCell}
                    className=' w-auto mr-1 px-1 py-3 '
                    icon={FileOutput}
                >
                    {t('insert')}
                </IconButton>
                <IconButton
                    onClick={handleClick}
                    className=' w-auto px-1 py-3 mr-1'
                    icon={(
                        copyOk ? Check : Copy
                    )}
                >
                    {t('copy')}
                </IconButton>
            </div>
        )
    }
    return (
        <div
            className="relative py-2 rounded"
            style={{
                width: 'auto'
            }}
        >
            <pre className='bg-slate-700 p-1 rounded'>
                <div className='flex flex-row justify-between'>
                    <div className='flex flex-row items-center flex-1 cursor-pointer ' onClick={toogleExpand}>
                        <span className=' h-5 w-5 border border-slate-200 rounded-[4px] flex justify-center items-center ' >
                            {/* {
                                           <ChevronUp className={cn('text-slate-200 transition-transform ', expand ? "rotate-180" : "")} />
                                       } */}
                            {
                                !isGenerating && (
                                    <ChevronUp className={cn('text-slate-200 transition-transform ', expand ? "rotate-180" : "")} />
                                )
                            }
                            {
                                isGenerating && (
                                    <Loader2 height={14} width={14} className='rotate text-slate-200 ' />
                                )
                            }
                        </span>
                        <span className='text-slate-200 ml-1'>
                            {language || 'code'}
                        </span>
                    </div>
                    {
                        renderTopbar()
                    }
                </div>
                <div className=' transition-all overflow-auto' style={{
                    height: expand ? 'auto' : '0'
                }}>
                    <code>
                        {children[0].props.children}
                    </code>
                </div>
            </pre>
            {
                expand && renderToolbar()
            }
            {(!isGenerating && isMermaid && mermaidSvg) && (
                <div className="mt-4">
                    <div ref={svgContainer} dangerouslySetInnerHTML={{ __html: mermaidSvg }} />
                    {renderMermaidToolbar()}
                </div>
            )}
            {
                (!isGenerating && isChart) && (
                    <div className='mt-4'>
                        {renderChart()}
                    </div>
                )
            }
            {
                (!isGenerating && isSvg) && (
                    <div className='mt-4'>
                        {renderSvg()}
                    </div>
                )
            }
        </div>
    );
});

Code.displayName = 'Code';

export default Code;