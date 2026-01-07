import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronUp, Copy, Edit, FileOutput, Loader2, Play, } from 'lucide-react';
import IconButton from 'chat-list/components/icon-button';

import { buildChatMessage, copyByClipboard, extractCodeFromMd, svgAsPng } from 'chat-list/utils';

import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import { setSessionStore } from 'chat-list/local/session';
import { useNavigate } from 'react-router-dom';
// import rehypeSanitize from 'rehype-sanitize'
import { runFunction } from 'chat-list/tools/sheet/python/util';
import useChatState from 'chat-list/hook/useChatState';
import CodePreview from 'chat-list/components/code-preview';
import sheetApi from '@api/sheet';
import slideApi from '@api/slide';
import docApi from '@api/doc';
import mermaid from 'mermaid';
import EChartRenderer from '../echart-render';
import SvgRender from '../svg-render';
import { parseChartOption } from 'chat-list/utils/remark-echart';
// import { chatByTemplate } from 'chat-list/service/message';
// import { IChatMessage } from 'chat-list/types/message';

const MermaidTheme = [
    { name: 'neutral', color: '#808080' },  // 中性灰
    { name: 'base', color: '#F1E2C2' },    // 黑色
    { name: 'default', color: '#936FDA' }, // 白色
    { name: 'dark', color: '#000000' },    // 黑色
    { name: 'forest', color: '#13540C' },  // 森林绿
];

export const Code = (props: any) => {
    const { children, } = props;
    const codeProps = children[0].props;
    const script: string = codeProps.children[0];

    const language = useMemo(() => {
        const codeClass = codeProps.className;
        const match = /language-(\w+)/.exec(codeClass || '');
        const lng = match ? match[1] : '';
        return lng;
    }, [codeProps.className]);
    const { docType, appendMsg, status, setPreview, sendMsg } = useChatState();
    const [copyOk, setCopyOk] = React.useState(false);
    const [running, setRunning] = useState(false);
    const [isGenerating, setIsGenerating] = useState(true);
    const [prevContent, setPrevContent] = useState(script);
    // const [language, setLanguage] = useState(lng);
    const [expand, setExpand] = useState(false);
    const [mermaidSvg, setMermaidSvg] = useState('');
    const svgContainer = useRef<HTMLDivElement>(null);
    const uidRef = useRef(`mermaid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
    const [theme, setTheme] = useState('neutral');
    const { t } = useTranslation();
    const navigate = useNavigate();
    const isMermaid = language === 'mermaid';
    const isChart = language === 'echart';
    const isSvg = language === 'svg';
    const isFunction = language === 'javascript' || language === 'python';
    const onRun = async () => {
        try {
            setRunning(true);

            let result;
            if (language === 'python') {
                result = await runFunction(script, 'main');
            } else {
                if (docType === 'sheet') {
                    result = await sheetApi.runScript(script);
                } else if (docType === 'doc') {
                    result = await docApi.runScript(script);
                }
            }
            // const result = await sheetApi.runScript(script);
            if (result) {
                appendMsg(buildChatMessage(`Script run result:${JSON.stringify(result)}.`, 'text', 'assistant'));
            } else {
                appendMsg(buildChatMessage(`Script run finished.`, 'text', 'assistant'));
            }

        } catch (e) {
            if (e) {
                appendMsg(buildChatMessage(`Exception: ${e.message}`, 'text', 'assistant'));
            }
        } finally {
            setRunning(false);
        }
    };
    const onEdit = () => {
        // setValue(script);
        //通过正则，判断script的语言类型,是JavaScript，还是python
        // const language = script.match(/^#!.*?\s(.*?)$/m);
        // const languageType = language ? language[1] : 'javascript';

        let target = '';
        if (!language || language === 'javascript') {
            target = 'javascript';
        } else if (language === 'python') {
            target = 'python';
        }
        // web page show preview
        if (docType == 'chat') {
            if (target == 'python') {
                setPreview({
                    title: 'Python',
                    component: (
                        <CodePreview key={script} code={script} />
                    )
                });
            }
            return;
        }

        if (target == 'python') {
            setSessionStore('python-code', script);
            navigate('/python-editor');
            return;
        } else if (target == 'javascript') {
            setSessionStore('javascript-code', script);
            navigate('/javascript-editor');
            return;
        }
        // const plg = plugins.find(p => p.action == target);
        // plg.code = script;
        // setMode('custom');
        // setPlugin(plg)

    };
    const onInsertCell = async () => {
        if (docType === 'sheet') {
            await sheetApi.insertText(script);
        } else if (docType == 'doc') {
            await docApi.insertText(script);
        } else if (docType == 'slide') {
            await slideApi.insertText(script);
        } else {
            await docApi.insertText(script, { type: 'text' });
        }
    };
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
    };
    const inserToDoc = async () => {
        const svg = svgContainer.current.childNodes[0] as SVGElement;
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
    // if (!copyCodeBtn) {
    //     return <pre className='bg-slate-700 p-1'>{children}</pre>;
    // }
    const insertTitle = useMemo(() => {
        let tip = '';
        if (docType === 'doc') {
            tip = t('common.insert_to_doc');
        } else if (docType == 'sheet') {
            tip = t('common.insert_to_sheet');
        }
        return tip;
    }, []);

    const renderTopbar = () => {
        return (
            <div className='flex flex-row '>
                {
                    isFunction && (
                        <>
                            <IconButton
                                disabled={status === 'processing'}
                                loading={running}
                                // title={status === 'processing' ? "Processing" : `Run code`}
                                onClick={onRun}
                                className={cn('h-5 w-5 bg-transparent hover:bg-transparent text-slate-200 text-[10px]', running ? "w-auto px-1" : "")}
                                icon={Play}
                            >
                                {
                                    running && t('common.running')
                                }
                            </IconButton>
                            <IconButton
                                // title={t('common.edit')}
                                onClick={onEdit}
                                className='h-5 w-5 ml-1 bg-transparent hover:bg-transparent text-slate-200'
                                icon={Edit}
                            >
                            </IconButton>
                        </>
                    )
                }
                <IconButton
                    // title={t('common.copy')}
                    onClick={handleClick}
                    className='h-5 w-5 ml-1 bg-transparent hover:bg-transparent text-slate-200'
                    icon={(
                        copyOk ? Check : Copy
                    )}
                >
                </IconButton>
                {
                    docType !== 'chat' && (
                        <IconButton
                            onClick={onInsertCell}
                            className='h-5 w-5 ml-1 bg-transparent hover:bg-transparent text-slate-200'
                            icon={FileOutput}
                        >

                        </IconButton>
                    )
                }
            </div>
        );
    };
    const renderToolbar = () => {
        return (
            <div className='flex flex-row mt-1 '>
                {
                    (isFunction && docType !== 'side') && (
                        <>
                            <IconButton
                                disabled={status === 'processing'}
                                loading={running}
                                // title={status === 'processing' ? "Processing" : `Run code`}
                                onClick={onRun}
                                className={' w-auto px-1 py-3 mr-1'}
                                icon={Play}
                            >
                                {
                                    running && t('common.running')
                                }
                                {
                                    !running && t('common.run')
                                }
                            </IconButton>
                            <IconButton
                                onClick={onEdit}
                                className=' w-auto mr-1 px-1 py-3 '
                                icon={Edit}
                            >
                                {t('common.edit')}
                            </IconButton>
                        </>
                    )
                }

                <IconButton
                    onClick={handleClick}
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
                            title={insertTitle}
                            onClick={onInsertCell}
                            className=' w-auto mr-1 px-1 py-3 '
                            icon={FileOutput}
                        >
                            {t('common.insert')}
                        </IconButton>
                    )
                }
            </div>
        );
    };

    const handleThemeChange = (value: string) => {
        setTheme(value);
    };

    const renderMermaidToolbar = () => {
        if (!isMermaid) return null;

        return (
            <div className="mt-4 flex items-center gap-2">
                {
                    docType !== 'chat' && (
                        <IconButton
                            title={insertTitle}
                            onClick={inserToDoc}
                            className=' w-auto mr-1 px-1 py-3 '
                            icon={FileOutput}
                        >
                            {t('common.insert')}
                        </IconButton>
                    )
                }
                {
                    (docType == 'chat' || docType == 'side') && (
                        <IconButton
                            onClick={copyDiagram}
                            className=' w-auto px-1 py-3 mr-1'
                            icon={(
                                copyOk ? Check : Copy
                            )}
                        >
                            {t('common.copy')}
                        </IconButton>
                    )
                }
                {/* {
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
                } */}
            </div>
        );
    };

    const renderChart = () => {
        try {
            if (!script) {
                return null;
            }

            const chartConfig = parseChartOption(script);
            console.log(chartConfig)
            return (
                <EChartRenderer
                    config={{
                        ...chartConfig,
                        title: null
                    }}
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
                <SvgRender svg={script}>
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
            let cancelled = false;

            const renderMermaid = async () => {
                try {
                    mermaid.initialize({
                        theme: theme,
                        startOnLoad: false,
                        flowchart: {
                            htmlLabels: true
                        }
                    });

                    const desiredWidth = (typeof window !== 'undefined') ? Math.max(900, Math.round(window.innerWidth * 0.9)) : 900;

                    const processSvg = (raw: string) => {
                        let svg = raw;
                        try {
                            if (typeof window !== 'undefined' && raw) {
                                const parser = new DOMParser();
                                const doc = parser.parseFromString(raw, 'text/html');
                                const svgEl = doc.querySelector('svg') as SVGElement;
                                svgEl.removeAttribute('style');
                                svgEl.removeAttribute('width');
                                svgEl.removeAttribute('height');

                                let maxWidthPx = desiredWidth;
                                try {
                                    const vb = svgEl.getAttribute('viewBox') || '';
                                    let naturalW: number | null = null;
                                    let naturalH: number | null = null;

                                    if (vb) {
                                        const nums = vb.match(/-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g);
                                        if (nums && nums.length >= 4) {
                                            naturalW = parseFloat(nums[2]);
                                            naturalH = parseFloat(nums[3]);
                                        }
                                    }

                                    if ((!isFinite(naturalW as number) || !isFinite(naturalH as number))) {
                                        const wAttr = svgEl.getAttribute('width');
                                        const hAttr = svgEl.getAttribute('height');
                                        if (wAttr && hAttr) {
                                            const w = parseFloat(wAttr as string);
                                            const h = parseFloat(hAttr as string);
                                            if (isFinite(w) && isFinite(h)) {
                                                naturalW = w;
                                                naturalH = h;
                                            }
                                        }
                                    }

                                    if (isFinite(naturalW as number) && isFinite(naturalH as number)) {
                                        const nw = naturalW as number;
                                        const nh = naturalH as number;
                                        const isTall = nh > nw;
                                        const maxScale = isTall ? 1 : 3.0;
                                        const capped = Math.min(desiredWidth, nw * maxScale);
                                        maxWidthPx = Math.max(nw, Math.min(capped, desiredWidth));
                                    }
                                } catch (e) {
                                    console.error('viewBox parse error:', e);
                                }

                                svgEl.setAttribute('style', `width:100%; display:block; max-width:${Math.round(maxWidthPx)}px;`);
                                svgEl.setAttribute('preserveAspectRatio', 'xMinYMid meet');
                                svg = new XMLSerializer().serializeToString(svgEl);
                            }
                        } catch (e) {
                            console.error('SVG adjust error:', e);
                        }
                        return svg;
                    };

                    const uid = uidRef.current;

                    if (typeof document !== 'undefined' && mermaid && (mermaid as any).mermaidAPI && typeof (mermaid as any).mermaidAPI.render === 'function') {
                        const temp = document.createElement('div');
                        temp.style.position = 'absolute';
                        temp.style.left = '-9999px';
                        temp.style.top = '0';
                        temp.style.width = `${desiredWidth}px`;
                        temp.style.height = 'auto';
                        document.body.appendChild(temp);

                        try {
                            await new Promise<void>(async (resolve, reject) => {
                                try {
                                    // (mermaid as any).mermaidAPI.render(uid, script, (svgCode: string) => {
                                    //     try {
                                    //         if (cancelled) return resolve();
                                    //         const finalSvg = processSvg(svgCode);
                                    //         if (!cancelled) setMermaidSvg(finalSvg);
                                    //         resolve();
                                    //     } catch (e) {
                                    //         reject(e);
                                    //     }
                                    // }, temp);

                                    const raw = await mermaid.render(uid, script);
                                    const svg = processSvg(raw);
                                    if (!cancelled) setMermaidSvg(svg);
                                    resolve();
                                } catch (e) {
                                    console.error('Mermaid rendering error:', e);
                                    // const newCode = await fixMermaidError(script, e.message);
                                    // try {
                                    //     const raw = await mermaid.render(uid, newCode);
                                    //     const svg = processSvg(raw);
                                    //     if (!cancelled) setMermaidSvg(svg);
                                    //     resolve();
                                    // } catch (e) {
                                    //     reject(e);
                                    // }
                                    // const prompt = `Fix mermaid render error.\n\nError:\n${e.message}`;
                                    // const msg: IChatMessage = buildChatMessage(prompt, 'text', 'user')
                                    // sendMsg(msg)
                                    reject(e);
                                }
                            });
                        } finally {
                            document.body.removeChild(temp);
                        }
                    } else {
                        // fallback
                        const raw = await mermaid.render(uid, script);
                        const svg = processSvg(raw);
                        if (!cancelled) setMermaidSvg(svg);
                    }
                } catch (error) {
                    console.error('Mermaid rendering error:', error);
                }
            };

            renderMermaid();
            return () => { cancelled = true; };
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

    if ((language == 'bash' || language == 'shell' || language == 'sh' || language == 'excel') && script.indexOf('\n') > 0) {
        return (
            <div className='bg-slate-700 p-2 rounded relative  group'>
                <code>
                    {children[0].props.children}
                </code>
                <div className=' absolute top-1 right-1  group-hover:opacity-100 opacity-0 transition-all'>
                    {
                        renderTopbar()
                    }
                </div>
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
                            {language || t('common.code')}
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
};

export default Code;