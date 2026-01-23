import React, { useState, useRef, useEffect } from 'react';
import { BaseCodeRenderer, CodeRendererProps } from './base-renderer';
import { ChevronDown, ChevronUp, Loader2 } from 'lucide-react';
import { Infographic } from '@antv/infographic';

/**
 * Renderer for @antv/infographic
 */
export class InfographicCodeRenderer extends BaseCodeRenderer {
    canHandle(language: string): boolean {
        return language === 'infographic';
    }

    renderContent(props: CodeRendererProps): React.ReactNode {
        return <InfographicContent {...props} />;
    }
}

/**
 * Component to render infographic content
 */
const InfographicContent: React.FC<CodeRendererProps> = ({ script }) => {
    const [showMore, setShowMore] = useState(false);

    // Extract the infographic DSL from script
    const infographicDSL = extractInfographicDSL(script);

    return (
        <div className="mt-2 border border-gray-200 rounded-lg overflow-hidden">
            {/* Main infographic rendering area */}
            <div className="p-4 bg-white">
                <InfographicRenderer dsl={infographicDSL} />
            </div>

            {/* Show more button */}
            <div className="border-t border-gray-200 bg-gray-50 p-3">
                <button
                    onClick={() => setShowMore(!showMore)}
                    className="flex items-center justify-center w-full py-2 px-4 text-sm text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors"
                >
                    {showMore ? (
                        <>
                            <ChevronUp className="w-4 h-4 mr-2" />
                            收起更多模板
                        </>
                    ) : (
                        <>
                            <ChevronDown className="w-4 h-4 mr-2" />
                            显示更多模板
                        </>
                    )}
                </button>
            </div>

            {/* More templates gallery */}
            {showMore && (
                <div className="border-t border-gray-200 p-4 bg-white">
                    <h3 className="text-sm font-medium text-gray-700 mb-3">更多模板示例</h3>
                    <div className="grid grid-cols-2 gap-4">
                        <TemplateGalleryItem
                            title="数据统计卡片"
                            type="stat-card"
                        />
                        <TemplateGalleryItem
                            title="进度仪表盘"
                            type="progress-dashboard"
                        />
                        <TemplateGalleryItem
                            title="趋势对比图"
                            type="trend-comparison"
                        />
                        <TemplateGalleryItem
                            title="排名榜单"
                            type="ranking-list"
                        />
                    </div>
                </div>
            )}
        </div>
    );
};

/**
 * Template gallery item component
 */
const TemplateGalleryItem: React.FC<{ title: string; type: string }> = ({ title, type }) => {
    const [isHovered, setIsHovered] = useState(false);

    return (
        <div
            className="border border-gray-200 rounded-lg p-3 cursor-pointer transition-all hover:shadow-md hover:border-blue-400"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
        >
            <div className="aspect-video bg-gray-100 rounded-md mb-2 flex items-center justify-center">
                <div className="text-gray-400 text-xs text-center">
                    {isHovered ? '点击使用' : '预览'}
                </div>
            </div>
            <div className="text-sm font-medium text-gray-700">{title}</div>
        </div>
    );
};

/**
 * Infographic renderer component using @antv/infographic
 */
const InfographicRenderer: React.FC<{ dsl: string }> = ({ dsl }) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const infographicRef = useRef<Infographic | null>(null);

    useEffect(() => {
        if (!containerRef.current) return;

        // Clean up previous infographic
        if (infographicRef.current) {
            try {
                infographicRef.current.destroy();
            } catch (error) {
                console.error('Error destroying infographic:', error);
            }
            infographicRef.current = null;
        }

        try {
            // Create infographic instance with container config
            const infographic = new Infographic({
                container: containerRef.current,
                width: '100%',
                height: '100%',
                editable: false,
            });

            infographicRef.current = infographic;

            // Render the DSL to the infographic
            infographic.render(dsl);

            return () => {
                if (infographicRef.current) {
                    try {
                        infographicRef.current.destroy();
                    } catch (error) {
                        console.error('Error destroying infographic:', error);
                    }
                    infographicRef.current = null;
                }
            };
        } catch (error) {
            console.error('Error initializing infographic:', error);
        }
    }, [dsl]);

    // If no DSL, show placeholder
    if (!dsl || dsl.trim().length === 0) {
        return (
            <div className="w-full h-full flex flex-col items-center justify-center text-gray-600">
                <div className="text-center space-y-2">
                    <div className="text-4xl mb-4">📊</div>
                    <div className="text-lg font-medium">信息图表</div>
                    <div className="text-sm text-gray-500">
                        请提供 infograhpic 配置
                    </div>
                </div>
            </div>
        );
    }

    return <div ref={containerRef} className="w-full h-full" />;
};

/**
 * Extract infographic DSL from script
 */
function extractInfographicDSL(script: string): string {
    // Remove code block markers if present
    let dsl = script
        .replace(/^```infographic\s*\n/, '')
        .replace(/```\s*$/, '')
        .trim();

    // If the DSL doesn't start with "infographic", prepend it
    if (!dsl.startsWith('infographic')) {
        dsl = `infographic ${dsl}`;
    }

    return dsl;
}

export default InfographicCodeRenderer;
