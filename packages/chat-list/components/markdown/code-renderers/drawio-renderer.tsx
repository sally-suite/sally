import React, { useEffect, useRef, useState } from 'react';
import { BaseCodeRenderer, CodeRendererProps } from './base-renderer';
import IconButton from 'chat-list/components/icon-button';
import { Edit2, FileOutput } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { generateDrawioUrl } from 'chat-list/utils/drawio';
import { openUrl } from 'chat-list/utils';
import html2canvas from 'html2canvas';
import sheetApi from '@api/sheet';
import docApi from '@api/doc';
import slideApi from '@api/slide';

function isDrawioXml(script: string): boolean {
    const content = script?.trim();
    if (!content) return false;
    return content.startsWith('<mxGraphModel') || content.includes('<mxfile');
}

/**
 * Renderer for draw.io / mxGraph code blocks
 */
export class DrawioRenderer extends BaseCodeRenderer {
    canHandle(language: string): boolean {
        return ['drawio', 'draw-io', 'mxgraph', 'xml'].includes(language);
    }

    renderContent(props: CodeRendererProps): React.ReactNode {
        const isDrawioLanguage = ['drawio', 'draw-io', 'mxgraph'].includes(props.language);
        const canRenderAsXml = isDrawioLanguage || (props.language === 'xml' && isDrawioXml(props.script));

        if (!canRenderAsXml || !props.script || props.isGenerating) {
            return null;
        }

        return (
            <div className="mt-4">
                <DrawioDiagram script={props.script} docType={props.docType} />
            </div>
        );
    }
}

function normalizeMxGraphXml(content: string): string {
    const xml = content.trim();
    if (!xml) return xml;
    if (xml.startsWith('<mxGraphModel')) return xml;
    if (!xml.includes('<mxfile')) return xml;

    try {
        const parser = new DOMParser();
        const doc = parser.parseFromString(xml, 'text/xml');
        const graphModel = doc.querySelector('mxGraphModel');
        if (graphModel) {
            return graphModel.outerHTML;
        }
    } catch (error) {
        console.error('[DrawioRenderer] normalize xml error:', error);
    }

    return xml;
}

const DrawioDiagram: React.FC<{ script: string; docType: string }> = ({ script, docType }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const graphRef = useRef<any>(null);
    const renderTimerRef = useRef<number | null>(null);
    const [rendered, setRendered] = useState(false);
    const { t } = useTranslation();

    useEffect(() => {
        let cancelled = false;

        const render = async () => {
            if (!containerRef.current || !script.trim()) return;

            try {
                const { Graph, ModelXmlSerializer, FitPlugin } = await import('@maxgraph/core');
                const nextContainer = document.createElement('div');
                nextContainer.className = 'w-full h-full p-4';
                nextContainer.style.position = 'relative';

                const graph = new Graph(nextContainer);
                graph.setEnabled(false);
                graph.popupMenuHandler?.setEnabled(false);

                const serializer = new ModelXmlSerializer((graph as any).model);
                serializer.import(normalizeMxGraphXml(script));

                const fitPlugin = graph.getPlugin<InstanceType<typeof FitPlugin>>('FitPlugin');
                if (fitPlugin && typeof (fitPlugin as any).fit === 'function') {
                    (fitPlugin as any).fit();
                } else if (typeof (graph as any).fit === 'function') {
                    (graph as any).fit();
                    (graph as any).center?.();
                }

                if (!cancelled && containerRef.current) {
                    const oldGraph = graphRef.current;
                    containerRef.current.innerHTML = '';
                    containerRef.current.appendChild(nextContainer);
                    graphRef.current = graph;
                    oldGraph?.destroy?.();
                    setRendered(true);
                } else {
                    graph?.destroy?.();
                }
            } catch (error) {
                // Keep last successful diagram to avoid flicker during streaming.
            }
        };

        if (renderTimerRef.current) {
            window.clearTimeout(renderTimerRef.current);
        }
        renderTimerRef.current = window.setTimeout(() => {
            render();
        }, 220);

        return () => {
            cancelled = true;
            if (renderTimerRef.current) {
                window.clearTimeout(renderTimerRef.current);
                renderTimerRef.current = null;
            }
        };
    }, [script]);

    useEffect(() => {
        return () => {
            try {
                graphRef.current?.destroy?.();
            } catch (error) {
                console.error('[DrawioRenderer] destroy error:', error);
            }
            graphRef.current = null;
            if (containerRef.current) {
                containerRef.current.innerHTML = '';
            }
            if (renderTimerRef.current) {
                window.clearTimeout(renderTimerRef.current);
                renderTimerRef.current = null;
            }
        };
    }, []);

    const handleInsert = async () => {
        if (!containerRef.current || docType === 'chat') return;

        const element = containerRef.current;
        const prevOverflow = element.style.overflow;
        const prevHeight = element.style.height;
        const prevWidth = element.style.width;

        element.style.overflow = 'visible';
        element.style.height = 'auto';
        element.style.width = 'auto';

        const captureWidth = Math.max(element.scrollWidth, element.clientWidth);
        const captureHeight = Math.max(element.scrollHeight, element.clientHeight);
        const canvas = await html2canvas(element, {
            backgroundColor: '#ffffff',
            width: captureWidth,
            height: captureHeight,
            windowWidth: captureWidth,
            windowHeight: captureHeight,
            scrollX: 0,
            scrollY: 0,
        });

        element.style.overflow = prevOverflow;
        element.style.height = prevHeight;
        element.style.width = prevWidth;

        const dataUrl = canvas.toDataURL('image/png');
        const width = canvas.width;
        const height = canvas.height;

        if (docType === 'sheet') {
            await sheetApi.insertImage(dataUrl, width, height);
        } else if (docType === 'doc') {
            if (height > width * 1.5) {
                await docApi.insertImage(dataUrl, width, height);
            } else {
                await docApi.insertImage(dataUrl);
            }
        } else if (docType === 'slide') {
            await slideApi.insertImage(dataUrl, width, height);
        }
    };

    const handleEdit = () => {
        const url = generateDrawioUrl(script, 'xml', {
            lightbox: false,
            dark: 'auto',
        });
        openUrl(url);
    };

    return (
        <>
            <div
                className="w-full bg-white border border-gray-200 rounded overflow-auto"
                style={{ height: 400 }}
            >
                <div
                    ref={containerRef}
                    className="w-full h-full p-4"
                    style={{ position: 'relative' }}
                />
            </div>
            {rendered && (
                <div className="mt-2 flex items-center gap-2">
                    {docType !== 'chat' && (
                        <IconButton
                            onClick={handleInsert}
                            className="w-auto mr-1 px-1 py-3"
                            icon={FileOutput}
                        >
                            {t('common.insert')}
                        </IconButton>
                    )}
                    <IconButton
                        onClick={handleEdit}
                        className="w-auto px-1 py-3 mr-1"
                        icon={Edit2}
                    >
                        {t('common.edit')}
                    </IconButton>
                </div>
            )}
        </>
    );
};
