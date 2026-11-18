import React from 'react';
import { useTranslation } from 'react-i18next';
import { MessageSquarePlus, ImagePlus, MousePointer2, Square } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { Button } from 'chat-list/components/ui/button';
import { IMAGE_EDIT_PRESETS } from 'chat-list/config/image-edit-presets';

export type ImageAnnotateTool = 'point' | 'rect';

export interface ImagePreviewActionBarProps {
    annotateEnabled: boolean;
    annotateTool: ImageAnnotateTool;
    onToggleAnnotate: () => void;
    onToolChange: (tool: ImageAnnotateTool) => void;
    onAddReference: () => void;
    onPreset: (presetId: string, promptHint: string) => void;
}

export default function ImagePreviewActionBar({
    annotateEnabled,
    annotateTool,
    onToggleAnnotate,
    onToolChange,
    onAddReference,
    onPreset,
}: ImagePreviewActionBarProps) {
    const { t } = useTranslation(['base']);

    return (
        <div
            className={cn(
                'flex-shrink-0 border-t border-gray-200 dark:border-slate-800',
                'bg-white dark:bg-slate-950 px-2 py-1.5 flex flex-col gap-1.5',
            )}
            role="toolbar"
            aria-label={t('base:common.image_preview_tools', 'Image tools')}
        >
            <div className="flex flex-row flex-wrap items-center gap-1">
                <Button
                    type="button"
                    variant={annotateEnabled ? 'default' : 'outline'}
                    size="sm"
                    className="h-7 text-xs gap-1"
                    onClick={onToggleAnnotate}
                >
                    <MessageSquarePlus className="h-3.5 w-3.5" />
                    {t('base:common.image_comment', 'Comment')}
                </Button>
                {annotateEnabled && (
                    <>
                        <Button
                            type="button"
                            variant={annotateTool === 'point' ? 'secondary' : 'ghost'}
                            size="sm"
                            className="h-7 w-7 p-0"
                            title={t('base:common.image_tool_point', 'Point')}
                            onClick={() => onToolChange('point')}
                        >
                            <MousePointer2 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                            type="button"
                            variant={annotateTool === 'rect' ? 'secondary' : 'ghost'}
                            size="sm"
                            className="h-7 w-7 p-0"
                            title={t('base:common.image_tool_rect', 'Rectangle')}
                            onClick={() => onToolChange('rect')}
                        >
                            <Square className="h-3.5 w-3.5" />
                        </Button>
                    </>
                )}
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs gap-1"
                    onClick={onAddReference}
                >
                    <ImagePlus className="h-3.5 w-3.5" />
                    {t('base:common.add_to_context', 'Add to context')}
                </Button>
            </div>
            <div className="flex flex-row flex-wrap gap-1">
                {IMAGE_EDIT_PRESETS.map((p) => (
                    <button
                        key={p.id}
                        type="button"
                        className="text-xs px-2 py-0.5 rounded-full border border-gray-200 dark:border-slate-700
                            text-gray-600 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800"
                        onClick={() => onPreset(p.id, p.promptHint)}
                    >
                        {t(p.labelKey, p.defaultLabel)}
                    </button>
                ))}
            </div>
        </div>
    );
}