import React, { useState, useRef, useEffect } from 'react';
import { BaseCodeRenderer, CodeRendererProps } from './base-renderer';
import { ChevronDown } from 'lucide-react';
import { Infographic } from '@antv/infographic';
import Modal from '../../modal';
import { InfographicToolbar } from '../code-toolbars';
import { useTranslation } from 'react-i18next';

/**
 * Template definition interface
 */
interface TemplateDefinition {
    id: string;
    name: string;
    category: string;
    dsl: string;
}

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

    renderToolbar(props: CodeRendererProps): React.ReactNode {
        // Toolbar is rendered within InfographicContent component
        return null;
    }
}

/**
 * Component to render infographic content
 */
const InfographicContent: React.FC<CodeRendererProps> = ({ script, docType }) => {
    const [currentDSL, setCurrentDSL] = useState('');
    const [open, setOpen] = useState(false);
    const { t } = useTranslation('base');
    // Extract the infographic DSL from script
    const infographicDSL = extractInfographicDSL(script);

    // Initialize current DSL
    useEffect(() => {
        setCurrentDSL(infographicDSL);
    }, [infographicDSL]);

    // Get current template category
    const currentTemplate = extractTemplateName(currentDSL);
    const currentCategory = getTemplateCategory(currentTemplate);

    // Get related templates based on current category
    const relatedTemplates = getRelatedTemplates(currentCategory, currentTemplate);

    // Handle template selection - replace template name but keep current data
    const handleTemplateSelect = (templateId: string) => {
        const newDSL = replaceTemplateName(currentDSL, templateId);
        setCurrentDSL(newDSL);
        setOpen(false);
    };

    const handleClose = () => {
        setOpen(false);
    };

    return (
        <div className="mt-2 border border-gray-200 rounded-lg overflow-hidden">
            {/* Main infographic rendering area */}
            <div className="p-4 bg-white">
                <InfographicRenderer dsl={currentDSL} docType={docType} />
            </div>

            {/* Show more button with Modal */}
            <div className="border-t border-gray-200 bg-gray-50 p-3">
                <button
                    onClick={() => setOpen(true)}
                    className="flex items-center justify-center w-full py-2 px-4 text-sm text-gray-700 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors"
                >
                    <ChevronDown className="w-4 h-4 mr-2" />
                    {t('common.more_templates')}
                </button>
                <Modal
                    open={open}
                    title={t('common.more_templates')}
                    showClose={true}
                    closeText={t('common.close')}
                    onClose={handleClose}
                    showConfirm={false}
                >
                    <div className='max-w-[80vw] overflow-auto' style={{ maxHeight: '80vh' }}>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                            {relatedTemplates.map((template) => (
                                <TemplateGalleryItem
                                    key={template.id}
                                    template={template}
                                    currentDSL={currentDSL}
                                    onSelect={() => handleTemplateSelect(template.id)}
                                />
                            ))}
                        </div>
                    </div>
                </Modal>
            </div>
        </div>
    );
};

/**
 * Template gallery item component with real preview
 */
const TemplateGalleryItem: React.FC<{
    template: TemplateDefinition;
    currentDSL: string;
    onSelect: () => void;
}> = ({ template, currentDSL, onSelect }) => {
    const [isHovered, setIsHovered] = useState(false);

    // Use current DSL with new template name for preview
    const previewDSL = replaceTemplateName(currentDSL, template.id);

    return (
        <div
            className="border border-gray-200 rounded-lg overflow-hidden cursor-pointer transition-all hover:shadow-md hover:border-blue-400"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            onClick={onSelect}
        >
            {/* Preview area with real infographic rendering */}
            <div className="aspect-video bg-gray-50">
                <InfographicRenderer dsl={previewDSL} preview />
            </div>
        </div>
    );
};

/**
 * Infographic renderer component using @antv/infographic
 */
const InfographicRenderer: React.FC<{ dsl: string; preview?: boolean; docType?: string }> = ({ dsl, preview = false, docType }) => {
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

            if (!infographicRef.current) {
                infographicRef.current = new Infographic({
                    container: containerRef.current,
                    width: '100%',
                    height: '100%',
                    editable: false,
                    // themeConfig: {
                    //     base: {
                    //         text: {
                    //             "font-size": 16
                    //         }
                    //     },
                    //     title: {
                    //         "font-size": 30
                    //     },
                    //     desc: {
                    //         "font-size": 18,
                    //         class: "xx"
                    //     }
                    // }
                });
                infographicRef.current.render(dsl);
            } else {
                infographicRef.current.update(dsl);
            }
            // Create infographic instance with container config
            // const infographic = new Infographic({
            //     container: containerRef.current,
            //     width: '100%',
            //     height: '100%',
            //     editable: false,
            // });

            // infographicRef.current = infographic;

            // Render the DSL to the infographic


            return () => {
                // if (infographicRef.current) {
                //     try {
                //         infographicRef.current.destroy();
                //     } catch (error) {
                //         console.error('Error destroying infographic:', error);
                //     }
                //     infographicRef.current = null;
                // }
            };
        } catch (error) {
            console.error('Error initializing infographic:', error);
        }
    }, [dsl]);

    // If no DSL, show placeholder
    if (!dsl || dsl.trim().length === 0) {
        return (
            <div className={`w-full h-full flex flex-col items-center justify-center text-gray-600 ${preview ? 'min-h-[120px]' : ''}`}>
                <div className="text-center space-y-2">
                    <div className={preview ? 'text-2xl mb-2' : 'text-4xl mb-4'}>📊</div>
                    {!preview && (
                        <>
                            <div className="text-lg font-medium">
                                Nothing to display
                            </div>
                            <div className="text-sm text-gray-500">
                                No infographic DSL provided
                            </div>
                        </>
                    )}
                </div>
            </div>
        );
    }

    return (
        <>
            <div ref={containerRef} className={`w-full h-full ${preview ? 'min-h-[32px]' : ''}`} />
            {!preview && <InfographicToolbar dsl={dsl} infographicRef={infographicRef} containerRef={containerRef} docType={docType || 'chat'} />}
        </>
    );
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

/**
 * Extract template name from DSL
 */
function extractTemplateName(dsl: string): string {
    const firstLine = dsl.split('\n')[0].trim();
    if (firstLine.startsWith('infographic ')) {
        return firstLine.replace('infographic ', '').trim();
    }
    return '';
}

/**
 * Replace template name in DSL while preserving data
 */
function replaceTemplateName(dsl: string, newTemplateName: string): string {
    const lines = dsl.split('\n');
    if (lines.length > 0 && lines[0].trim().startsWith('infographic ')) {
        // Replace the template name in the first line
        lines[0] = `infographic ${newTemplateName}`;
    } else {
        // If the first line doesn't start with "infographic", prepend it
        lines.unshift(`infographic ${newTemplateName}`);
    }
    return lines.join('\n');
}

/**
 * Get category from template name
 */
function getTemplateCategory(templateName: string): string {
    if (!templateName) return 'Other';
    const parts = templateName.split('-');
    if (parts.length > 0) {
        const cat = parts[0].toLowerCase();
        switch (cat) {
            case 'chart': return 'Charts';
            case 'compare': return 'Comparison';
            case 'hierarchy': return 'Hierarchy';
            case 'list': return 'Lists';
            case 'relation': return 'Relation';
            case 'sequence': return 'Sequence';
            default: return 'Other';
        }
    }
    return 'Other';
}

/**
 * Template database with all templates from SKILL.md
 */
const TEMPLATES_DATABASE: TemplateDefinition[] = [
    // Charts
    { id: 'chart-bar-plain-text', name: '柱状图纯文本', category: 'Charts', dsl: 'infographic chart-bar-plain-text' },
    { id: 'chart-column-simple', name: '柱状图', category: 'Charts', dsl: 'infographic chart-column-simple' },
    { id: 'chart-line-plain-text', name: '折线图纯文本', category: 'Charts', dsl: 'infographic chart-line-plain-text' },
    { id: 'chart-pie-compact-card', name: '饼图卡片', category: 'Charts', dsl: 'infographic chart-pie-compact-card' },
    { id: 'chart-pie-donut-pill-badge', name: '甜甜圈图药丸徽章', category: 'Charts', dsl: 'infographic chart-pie-donut-pill-badge' },
    { id: 'chart-pie-donut-plain-text', name: '甜甜圈图纯文本', category: 'Charts', dsl: 'infographic chart-pie-donut-plain-text' },
    { id: 'chart-pie-plain-text', name: '饼图纯文本', category: 'Charts', dsl: 'infographic chart-pie-plain-text' },
    { id: 'chart-wordcloud', name: '词云', category: 'Charts', dsl: 'infographic chart-wordcloud' },

    // Comparison
    { id: 'compare-binary-horizontal-badge-card-arrow', name: '二元对比徽章卡片箭头', category: 'Comparison', dsl: 'infographic compare-binary-horizontal-badge-card-arrow' },
    { id: 'compare-binary-horizontal-simple-fold', name: '二元对比简单折叠', category: 'Comparison', dsl: 'infographic compare-binary-horizontal-simple-fold' },
    { id: 'compare-binary-horizontal-underline-text-vs', name: '二元对比下划线VS', category: 'Comparison', dsl: 'infographic compare-binary-horizontal-underline-text-vs' },
    { id: 'compare-hierarchy-left-right-circle-node-pill-badge', name: '层级对比左右圆形节点', category: 'Comparison', dsl: 'infographic compare-hierarchy-left-right-circle-node-pill-badge' },
    { id: 'compare-quadrant-quarter-circular', name: '四象限圆形', category: 'Comparison', dsl: 'infographic compare-quadrant-quarter-circular' },
    { id: 'compare-quadrant-quarter-simple-card', name: '四象限简单卡片', category: 'Comparison', dsl: 'infographic compare-quadrant-quarter-simple-card' },
    { id: 'compare-swot', name: 'SWOT分析', category: 'Comparison', dsl: 'infographic compare-swot' },

    // Hierarchy
    { id: 'hierarchy-mindmap-branch-gradient-capsule-item', name: '思维导图分支渐变胶囊', category: 'Hierarchy', dsl: 'infographic hierarchy-mindmap-branch-gradient-capsule-item' },
    { id: 'hierarchy-mindmap-level-gradient-compact-card', name: '思维导图层级渐变紧凑卡片', category: 'Hierarchy', dsl: 'infographic hierarchy-mindmap-level-gradient-compact-card' },
    { id: 'hierarchy-structure', name: '层级结构', category: 'Hierarchy', dsl: 'infographic hierarchy-structure' },
    { id: 'hierarchy-tree-curved-line-rounded-rect-node', name: '树形曲线圆角矩形', category: 'Hierarchy', dsl: 'infographic hierarchy-tree-curved-line-rounded-rect-node' },
    { id: 'hierarchy-tree-tech-style-badge-card', name: '科技树形徽章卡片', category: 'Hierarchy', dsl: 'infographic hierarchy-tree-tech-style-badge-card' },
    { id: 'hierarchy-tree-tech-style-capsule-item', name: '科技树形胶囊', category: 'Hierarchy', dsl: 'infographic hierarchy-tree-tech-style-capsule-item' },

    // Lists
    { id: 'list-column-done-list', name: '完成列表', category: 'Lists', dsl: 'infographic list-column-done-list' },
    { id: 'list-column-simple-vertical-arrow', name: '简单垂直箭头', category: 'Lists', dsl: 'infographic list-column-simple-vertical-arrow' },
    { id: 'list-column-vertical-icon-arrow', name: '垂直图标箭头', category: 'Lists', dsl: 'infographic list-column-vertical-icon-arrow' },
    { id: 'list-grid-badge-card', name: '网格徽章卡片', category: 'Lists', dsl: 'infographic list-grid-badge-card' },
    { id: 'list-grid-candy-card-lite', name: '网格糖果卡片轻量', category: 'Lists', dsl: 'infographic list-grid-candy-card-lite' },
    { id: 'list-grid-ribbon-card', name: '网格丝带卡片', category: 'Lists', dsl: 'infographic list-grid-ribbon-card' },
    { id: 'list-row-horizontal-icon-arrow', name: '水平图标箭头', category: 'Lists', dsl: 'infographic list-row-horizontal-icon-arrow' },
    { id: 'list-sector-plain-text', name: '扇形纯文本', category: 'Lists', dsl: 'infographic list-sector-plain-text' },
    { id: 'list-zigzag-down-compact-card', name: '向下锯齿紧凑卡片', category: 'Lists', dsl: 'infographic list-zigzag-down-compact-card' },
    { id: 'list-zigzag-down-simple', name: '向下锯齿简单', category: 'Lists', dsl: 'infographic list-zigzag-down-simple' },
    { id: 'list-zigzag-up-compact-card', name: '向上锯齿紧凑卡片', category: 'Lists', dsl: 'infographic list-zigzag-up-compact-card' },
    { id: 'list-zigzag-up-simple', name: '向上锯齿简单', category: 'Lists', dsl: 'infographic list-zigzag-up-simple' },

    // Relation
    { id: 'relation-dagre-flow-tb-animated-badge-card', name: '流程动画徽章卡片', category: 'Relation', dsl: 'infographic relation-dagre-flow-tb-animated-badge-card' },
    { id: 'relation-dagre-flow-tb-animated-simple-circle-node', name: '流程动画简单圆形', category: 'Relation', dsl: 'infographic relation-dagre-flow-tb-animated-simple-circle-node' },
    { id: 'relation-dagre-flow-tb-badge-card', name: '流程徽章卡片', category: 'Relation', dsl: 'infographic relation-dagre-flow-tb-badge-card' },
    { id: 'relation-dagre-flow-tb-simple-circle-node', name: '流程简单圆形', category: 'Relation', dsl: 'infographic relation-dagre-flow-tb-simple-circle-node' },

    // Sequence
    { id: 'sequence-ascending-stairs-3d-underline-text', name: '上升阶梯3D下划线', category: 'Sequence', dsl: 'infographic sequence-ascending-stairs-3d-underline-text' },
    { id: 'sequence-ascending-steps', name: '上升步骤', category: 'Sequence', dsl: 'infographic sequence-ascending-steps' },
    { id: 'sequence-circular-simple', name: '环形简单', category: 'Sequence', dsl: 'infographic sequence-circular-simple' },
    { id: 'sequence-color-snake-steps-horizontal-icon-line', name: '彩色蛇形步骤', category: 'Sequence', dsl: 'infographic sequence-color-snake-steps-horizontal-icon-line' },
    { id: 'sequence-cylinders-3d-simple', name: '圆柱体3D简单', category: 'Sequence', dsl: 'infographic sequence-cylinders-3d-simple' },
    { id: 'sequence-filter-mesh-simple', name: '过滤器网格简单', category: 'Sequence', dsl: 'infographic sequence-filter-mesh-simple' },
    { id: 'sequence-funnel-simple', name: '漏斗简单', category: 'Sequence', dsl: 'infographic sequence-funnel-simple' },
    { id: 'sequence-horizontal-zigzag-underline-text', name: '水平锯齿下划线', category: 'Sequence', dsl: 'infographic sequence-horizontal-zigzag-underline-text' },
    { id: 'sequence-mountain-underline-text', name: '山峰下划线', category: 'Sequence', dsl: 'infographic sequence-mountain-underline-text' },
    { id: 'sequence-pyramid-simple', name: '金字塔简单', category: 'Sequence', dsl: 'infographic sequence-pyramid-simple' },
    { id: 'sequence-roadmap-vertical-plain-text', name: '路线图垂直纯文本', category: 'Sequence', dsl: 'infographic sequence-roadmap-vertical-plain-text' },
    { id: 'sequence-roadmap-vertical-simple', name: '路线图垂直简单', category: 'Sequence', dsl: 'infographic sequence-roadmap-vertical-simple' },
    { id: 'sequence-snake-steps-compact-card', name: '蛇形步骤紧凑卡片', category: 'Sequence', dsl: 'infographic sequence-snake-steps-compact-card' },
    { id: 'sequence-snake-steps-simple', name: '蛇形步骤简单', category: 'Sequence', dsl: 'infographic sequence-snake-steps-simple' },
    { id: 'sequence-snake-steps-underline-text', name: '蛇形步骤下划线', category: 'Sequence', dsl: 'infographic sequence-snake-steps-underline-text' },
    { id: 'sequence-stairs-front-compact-card', name: '阶梯前视紧凑卡片', category: 'Sequence', dsl: 'infographic sequence-stairs-front-compact-card' },
    { id: 'sequence-stairs-front-pill-badge', name: '阶梯前视药丸徽章', category: 'Sequence', dsl: 'infographic sequence-stairs-front-pill-badge' },
    { id: 'sequence-timeline-rounded-rect-node', name: '时间线圆角矩形', category: 'Sequence', dsl: 'infographic sequence-timeline-rounded-rect-node' },
    { id: 'sequence-timeline-simple', name: '时间线简单', category: 'Sequence', dsl: 'infographic sequence-timeline-simple' },
    { id: 'sequence-zigzag-pucks-3d-simple', name: '锯齿冰球3D简单', category: 'Sequence', dsl: 'infographic sequence-zigzag-pucks-3d-simple' },
    { id: 'sequence-zigzag-steps-underline-text', name: '锯齿步骤下划线', category: 'Sequence', dsl: 'infographic sequence-zigzag-steps-underline-text' }
];

/**
 * Get related templates based on category
 */
function getRelatedTemplates(category: string, currentTemplateId: string): TemplateDefinition[] {
    return TEMPLATES_DATABASE.filter(t => t.category === category && t.id !== currentTemplateId);
}

export default InfographicCodeRenderer;
