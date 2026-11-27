import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { MessageSquarePlus, ChevronDown, Sparkles, Ratio, Send } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';
import { Button } from 'chat-list/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from 'chat-list/components/ui/popover';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from 'chat-list/components/ui/select';
import { IMAGE_EDIT_PRESETS, IMAGE_EDIT_PRESETS_PINNED } from 'chat-list/config/image-edit-presets';
import { IMAGE_ASPECT_RATIOS } from 'chat-list/config/image-aspect-ratios';
import {
    computeToolbarBelowImage,
    subscribePreviewImageLayout,
    type PreviewToolbarAnchor,
} from 'chat-list/utils/image-preview-geometry';

// 高于面板内容（resize handle z-30），低于 Dialog 遮罩/弹窗（z-40/z-50），
// 否则 portal 到 body 的工具栏会盖在弹窗遮罩上
const TOOLBAR_Z = 35;
const HOST_SELECTOR = '.sally-image-preview-host';
const GAP_BELOW_IMAGE_PX = 10;
const HOST_SIDE_INSET_PX = 12;
const HOST_BOTTOM_PAD_PX = 8;
const TOOLBAR_MIN_WIDTH_PX = 500;

export interface ImagePreviewActionBarProps {
    annotateEnabled: boolean;
    onToggleAnnotate: () => void;
    onPreset: (presetId: string, promptHint: string) => void;
    aspectRatioValue: string;
    onAspectRatioChange: (ratioId: string) => void;
    onSend: () => void | Promise<void>;
    sendDisabled?: boolean;
}

export const IMAGE_PREVIEW_ACTION_BAR_HEIGHT_PX = 44;

export default function ImagePreviewActionBar({
    annotateEnabled,
    onToggleAnnotate,
    onPreset,
    aspectRatioValue,
    onAspectRatioChange,
    onSend,
    sendDisabled = false,
}: ImagePreviewActionBarProps) {
    const { t } = useTranslation(['base']);
    const [menuOpen, setMenuOpen] = useState(false);
    const toolbarRef = useRef<HTMLDivElement>(null);
    const [visiblePinnedCount, setVisiblePinnedCount] = useState<number | null>(null);
    const [anchor, setAnchor] = useState<PreviewToolbarAnchor | null>(null);
    const [barHeight, setBarHeight] = useState(IMAGE_PREVIEW_ACTION_BAR_HEIGHT_PX);

    const { pinned, overflow } = useMemo(() => {
        const byPin = IMAGE_EDIT_PRESETS.filter((p) => p.pinned);
        const pinnedList = (byPin.length > 0 ? byPin : IMAGE_EDIT_PRESETS.slice(0, IMAGE_EDIT_PRESETS_PINNED));
        const pinnedIds = new Set(pinnedList.map((p) => p.id));
        const rest = IMAGE_EDIT_PRESETS.filter((p) => !pinnedIds.has(p.id));
        return { pinned: pinnedList, overflow: rest };
    }, []);

    useEffect(() => {
        return subscribePreviewImageLayout(
            () => document.querySelector(HOST_SELECTOR) as HTMLElement | null,
            (imgRect) => {
                const hostEl = document.querySelector(HOST_SELECTOR);
                if (!imgRect || !hostEl) {
                    setAnchor(null);
                    return;
                }
                const host = hostEl.getBoundingClientRect();
                const base = computeToolbarBelowImage(
                    imgRect,
                    host,
                    barHeight,
                    GAP_BELOW_IMAGE_PX,
                    HOST_SIDE_INSET_PX,
                    HOST_BOTTOM_PAD_PX,
                );
                const width = Math.max(base.width, TOOLBAR_MIN_WIDTH_PX);
                const centerX = base.left + base.width / 2;
                const hostLeft = host.left + HOST_SIDE_INSET_PX;
                const hostRight = host.right - HOST_SIDE_INSET_PX;
                let left = centerX - width / 2;
                if (left < hostLeft) left = hostLeft;
                if (left + width > hostRight) {
                    left = Math.max(hostLeft, hostRight - width);
                }
                setAnchor({ ...base, left, width });
            },
        );
    }, [barHeight]);

    const maxPinned = pinned.length;
    const effectiveVisible =
        visiblePinnedCount == null ? maxPinned : Math.min(visiblePinnedCount, maxPinned);

    const visiblePinned = pinned.slice(0, effectiveVisible);
    const collapsedPinned = pinned.slice(effectiveVisible);
    const menuPresets = useMemo(
        () => [...collapsedPinned, ...overflow],
        [collapsedPinned, overflow],
    );

    useEffect(() => {
        setVisiblePinnedCount(null);
    }, [anchor?.width, pinned.length]);

    useLayoutEffect(() => {
        const el = toolbarRef.current;
        if (el) {
            const h = el.offsetHeight;
            if (h > 0 && Math.abs(h - barHeight) > 1) setBarHeight(h);
        }
        if (!el) return;
        if (el.scrollWidth > el.clientWidth + 1 && effectiveVisible > 0) {
            setVisiblePinnedCount(effectiveVisible - 1);
        }
    }, [
        effectiveVisible,
        maxPinned,
        anchor?.width,
        menuPresets.length,
        annotateEnabled,
        aspectRatioValue,
        sendDisabled,
        barHeight,
        t,
    ]);

    const presetChip = (p: (typeof IMAGE_EDIT_PRESETS)[0]) => (
        <button
            key={p.id}
            type="button"
            className={cn(
                'shrink-0 rounded-full border border-white/45 dark:border-white/12',
                'bg-white/38 dark:bg-white/8 backdrop-blur-md',
                'text-slate-900 dark:text-foreground hover:bg-white/80 dark:hover:bg-accent/90',
                'transition-colors shadow-sm h-8 inline-flex items-center px-3 text-xs whitespace-nowrap',
            )}
            onClick={() => onPreset(p.id, p.promptHint)}
        >
            {t(p.labelKey, p.defaultLabel)}
        </button>
    );

    if (!anchor) return null;

    const bar = (
        <div
            role="presentation"
            className="fixed flex justify-center pointer-events-none"
            style={{
                zIndex: TOOLBAR_Z,
                left: anchor.left,
                width: anchor.width,
                top: anchor.top,
            }}
        >
            <div
                ref={toolbarRef}
                role="toolbar"
                aria-label={t('base:common.image_preview_tools', 'Image tools')}
                className={cn(
                    'pointer-events-auto inline-flex flex-row flex-nowrap items-center gap-2',
                    'rounded-full border border-white/35 dark:border-white/12',
                    'bg-gradient-to-b from-white/62 via-white/48 to-white/38',
                    'dark:from-card/62 dark:via-card/48 dark:to-card/38',
                    'backdrop-blur-2xl backdrop-saturate-150',
                    'px-3 py-2',
                    'shadow-[0_10px_36px_rgba(15,23,42,0.14)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.45)]',
                    'w-full min-w-[500px] max-w-full overflow-hidden',
                )}
            >
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className={cn(
                        'h-8 shrink-0 rounded-full text-xs gap-1.5 px-3 border-0 shadow-sm',
                        annotateEnabled
                            ? 'bg-primary text-white hover:bg-primary/90 hover:text-white'
                            : 'bg-white/70 dark:bg-secondary/85 text-slate-900 dark:text-foreground hover:bg-white dark:hover:bg-accent',
                    )}
                    onClick={onToggleAnnotate}
                >
                    <MessageSquarePlus className="h-3.5 w-3.5 shrink-0" />
                    <span className="whitespace-nowrap">{t('base:common.image_comment', 'Comment')}</span>
                </Button>

                <Select value={aspectRatioValue} onValueChange={onAspectRatioChange}>
                    <SelectTrigger
                        className={cn(
                            'h-8 w-[7.25rem] shrink-0 rounded-full text-xs gap-1 px-2.5',
                            'bg-white/70 dark:bg-secondary/85 border-white/40 dark:border-white/12 shadow-sm',
                            'text-slate-900 dark:text-foreground',
                        )}
                        aria-label={t('base:common.image_aspect_ratio', 'Aspect ratio')}
                    >
                        <Ratio className="h-3.5 w-3.5 shrink-0 opacity-70 mr-0.5" />
                        <SelectValue placeholder={t('base:common.image_ratio_default', 'Default')} />
                    </SelectTrigger>
                    <SelectContent side="top" className="z-[200]">
                        {IMAGE_ASPECT_RATIOS.map((opt) => (
                            <SelectItem key={opt.id} value={opt.id} className="text-xs">
                                {opt.labelKey ? t(opt.labelKey, opt.label) : opt.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>

                <div className="h-6 w-px bg-white/50 dark:bg-white/15 shrink-0" aria-hidden />

                {visiblePinned.map((p) => presetChip(p))}

                {menuPresets.length > 0 && (
                    <Popover open={menuOpen} onOpenChange={setMenuOpen}>
                        <PopoverTrigger asChild>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-8 shrink-0 rounded-full text-xs gap-1 border-0 bg-white/70 dark:bg-secondary/85 text-slate-900 dark:text-foreground hover:bg-white dark:hover:bg-accent shadow-sm px-3"
                            >
                                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                                <span className="whitespace-nowrap">{t('base:common.image_more_presets', 'More')}</span>
                                <ChevronDown className="h-3 w-3 shrink-0 opacity-70" />
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent
                            align="end"
                            side="top"
                            sideOffset={10}
                            className="w-52 p-2 rounded-xl z-[200]"
                        >
                            <p className="text-xs text-muted-foreground px-2 pb-1.5">
                                {t('base:common.image_preset_menu', 'Edit presets')}
                            </p>
                            <div className="flex flex-col gap-0.5">
                                {menuPresets.map((p) => (
                                    <button
                                        key={p.id}
                                        type="button"
                                        className="text-left text-sm px-2 py-1.5 rounded-lg hover:bg-muted transition-colors"
                                        onClick={() => {
                                            onPreset(p.id, p.promptHint);
                                            setMenuOpen(false);
                                        }}
                                    >
                                        {t(p.labelKey, p.defaultLabel)}
                                    </button>
                                ))}
                            </div>
                        </PopoverContent>
                    </Popover>
                )}

                <div className="h-6 w-px bg-white/50 dark:bg-white/15 shrink-0 ml-0.5" aria-hidden />
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={sendDisabled}
                    className={cn(
                        'h-8 shrink-0 rounded-full text-xs gap-1.5 px-3 border-0 shadow-sm ml-auto',
                        sendDisabled
                            ? 'cursor-not-allowed bg-slate-200/60 dark:bg-muted/50 text-slate-500 dark:text-muted-foreground opacity-100'
                            : 'bg-primary text-white hover:bg-primary/90 hover:text-white',
                    )}
                    onClick={() => void onSend()}
                >
                    <Send className="h-3.5 w-3.5 shrink-0" />
                    <span className="whitespace-nowrap">
                        {t('base:common.send', 'Send')}
                    </span>
                </Button>
            </div>
        </div>
    );

    return createPortal(bar, document.body);
}