import React, { useEffect, useRef, useState } from 'react';
import { BaseCodeRenderer, CodeRendererProps } from './base-renderer';
import { MermaidToolbar } from '../code-toolbars';
import mermaid from 'mermaid';

/**
 * Renderer for Mermaid diagrams
 */
export class MermaidRenderer extends BaseCodeRenderer {
    canHandle(language: string): boolean {
        return language === 'mermaid';
    }

    renderContent(props: CodeRendererProps): React.ReactNode {
        return <MermaidDiagram {...props} />;
    }

    renderToolbar(props: CodeRendererProps): React.ReactNode {
        // Toolbar is rendered within MermaidDiagram component
        return null;
    }
}

const MermaidDiagram: React.FC<CodeRendererProps> = ({ script, isGenerating, docType }) => {
    const [mermaidSvg, setMermaidSvg] = useState('');
    const [theme, setTheme] = useState('neutral');
    const svgContainer = useRef<HTMLDivElement>(null);
    const uidRef = useRef(`mermaid-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);

    useEffect(() => {
        if (isGenerating || !script) {
            return;
        }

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

                const desiredWidth = (typeof window !== 'undefined')
                    ? Math.max(900, Math.round(window.innerWidth * 0.9))
                    : 900;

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
                                (mermaid as any).mermaidAPI.render(uid, script, (svgCode: string) => {
                                    try {
                                        if (cancelled) return resolve();
                                        const finalSvg = processSvg(svgCode);
                                        if (!cancelled) setMermaidSvg(finalSvg);
                                        resolve();
                                    } catch (e) {
                                        reject(e);
                                    }
                                }, temp);
                                resolve();
                            } catch (e) {
                                console.error('Mermaid rendering error:', e);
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
    }, [script, theme, isGenerating]);

    if (!mermaidSvg) {
        return null;
    }

    return (
        <div className="mt-4">
            <div ref={svgContainer} dangerouslySetInnerHTML={{ __html: mermaidSvg }} />
            <MermaidToolbar script={script} svgContainer={svgContainer} docType={docType} />
        </div>
    );
};
