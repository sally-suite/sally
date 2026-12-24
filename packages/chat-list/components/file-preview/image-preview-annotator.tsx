import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { v4 as uuidv4 } from 'uuid';
import { Trash2, X, ImagePlus } from 'lucide-react';
import { IMAGE_EDIT_PRESETS } from 'chat-list/config/image-edit-presets';
import {
    IMAGE_ASPECT_RATIOS,
    IMAGE_ASPECT_RATIO_DEFAULT_ID,
} from 'chat-list/config/image-aspect-ratios';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { Button } from 'chat-list/components/ui/button';
import { Textarea } from 'chat-list/components/ui/textarea';
import ProjectFilePickerDialog from 'chat-list/components/file-list-viewer/project-file-picker-dialog';
import { cn } from 'chat-list/lib/utils';
import type { ImageAnnotationData, ImageAnnotationMark } from 'chat-list/types/context-image';
import {
    deleteImageAnnotationMark,
    markLabel,
    mergeImageAnnotationItem,
    removeImageAnnotationContext,
    updateImageAnnotationMark,
} from 'chat-list/utils/image-context';
import type { PreviewImageRect } from 'chat-list/utils/image-preview-geometry';
import { subscribePreviewImageLayout } from 'chat-list/utils/image-preview-geometry';

const DRAG_THRESHOLD_PX = 8;
const MIN_RECT_PX = 6;
const OVERLAY_Z = 40;
const POPOVER_Z = 40;

const IMAGE_MARK_TAG_BASE = cn(
    'rounded-full border border-white/25',
    'bg-primary text-white',
    'backdrop-blur-xl backdrop-saturate-150',
    'shadow-[0_6px_20px_rgba(15,23,42,0.38)]',
);

const FLOAT_TAG_CLASS = cn(
    IMAGE_MARK_TAG_BASE,
    'inline-flex items-center gap-1 max-w-[220px] px-2.5 py-1',
    'text-[11px] font-medium leading-tight transition-colors hover:brightness-110',
);

const MARK_INDEX_BADGE = cn(
    IMAGE_MARK_TAG_BASE,
    'inline-flex items-center justify-center min-w-[14px] h-[14px] px-1',
    'text-[9px] font-semibold pointer-events-none',
);

interface PendingMark {
    kind: 'point' | 'rect';
    x?: number;
    y?: number;
    x1?: number;
    y1?: number;
    x2?: number;
    y2?: number;
    clientX: number;
    clientY: number;
}

interface PointerStart {
    clientX: number;
    clientY: number;
    x: number;
    y: number;
}

function markHasCaption(m: ImageAnnotationMark): boolean {
    return Boolean(m.comment?.trim() || m.presetKey || m.referencePaths?.length);
}

function isLegacyFullPresetRect(m: ImageAnnotationMark): boolean {
    return Boolean(
        m.presetKey
            && (m.kind === 'rect' || !m.kind)
            && m.x1 === 0
            && m.y1 === 0
            && m.x2 === 100
            && m.y2 === 100,
    );
}

function normalizeMark(m: ImageAnnotationMark): ImageAnnotationMark {
    if (isLegacyFullPresetRect(m)) {
        const { x1, y1, x2, y2, ...rest } = m;
        return { ...rest, kind: 'preset' };
    }
    if (m.kind === 'preset' || (m.presetKey && m.x == null && m.x1 == null)) {
        return { ...m, kind: 'preset' };
    }
    if (m.kind) return m;
    if (m.x != null && m.y != null && m.x1 == null && m.y1 == null) {
        return { ...m, kind: 'point' };
    }
    return { ...m, kind: 'rect' };
}

function presetDisplayName(m: ImageAnnotationMark, t: (key: string, defaultValue?: string) => string): string {
    const p = IMAGE_EDIT_PRESETS.find((x) => x.id === m.presetKey);
    return p ? t(p.labelKey, p.defaultLabel) : t('base:common.image_preset', 'Preset');
}

function FloatingTagChip({
    label,
    title,
    onRemove,
    removeAriaLabel,
}: {
    label: string;
    title?: string;
    onRemove: () => void;
    removeAriaLabel: string;
}) {
    return (
        <span className={cn(FLOAT_TAG_CLASS, 'pointer-events-auto')} title={title || label}>
            <span className="truncate">{label}</span>
            <button
                type="button"
                className="shrink-0 rounded-full p-0.5 hover:bg-white/25 focus:outline-none focus-visible:ring-1 focus-visible:ring-white"
                aria-label={removeAriaLabel}
                onClick={(e) => {
                    e.stopPropagation();
                    onRemove();
                }}
            >
                <X className="h-3 w-3" />
            </button>
        </span>
    );
}

function ImageMetaTagStrip({
    presetMarks,
    aspectRatioLabel,
    onDeletePreset,
    onClearAspectRatio,
}: {
    presetMarks: ImageAnnotationMark[];
    aspectRatioLabel: string | null;
    onDeletePreset: (markId: string) => void;
    onClearAspectRatio?: () => void;
}) {
    const { t } = useTranslation(['base']);
    if (!presetMarks.length && !aspectRatioLabel) return null;
    return (
        <div className="absolute top-2 left-2 right-2 z-[4] flex flex-wrap gap-1.5 pointer-events-none [&_button]:pointer-events-auto">
            {aspectRatioLabel && onClearAspectRatio && (
                <FloatingTagChip
                    label={aspectRatioLabel}
                    onRemove={onClearAspectRatio}
                    removeAriaLabel={t('base:common.image_tag_remove', 'Remove {{label}}', { label: aspectRatioLabel })}
                />
            )}
            {presetMarks.map((m) => {
                const label = presetDisplayName(m, t);
                return (
                    <FloatingTagChip
                        key={m.id}
                        label={label}
                        title={m.comment || label}
                        onRemove={() => onDeletePreset(m.id)}
                        removeAriaLabel={t('base:common.image_tag_remove', 'Remove {{label}}', { label })}
                    />
                );
            })}
        </div>
    );
}

function toPercent(clientX: number, clientY: number, rect: PreviewImageRect): { x: number; y: number } | null {
    if (
        clientX < rect.left || clientX > rect.left + rect.width ||
        clientY < rect.top || clientY > rect.top + rect.height
    ) {
        return null;
    }
    return {
        x: ((clientX - rect.left) / rect.width) * 100,
        y: ((clientY - rect.top) / rect.height) * 100,
    };
}

function MarkSpatialLabel({
    label,
    active,
    onDelete,
    removeAriaLabel,
    style,
}: {
    label: string;
    active: boolean;
    onDelete: () => void;
    removeAriaLabel: string;
    style: React.CSSProperties;
}) {
    return (
        <span
            className={cn(
                'absolute z-[1] pointer-events-auto',
                active && '[&>span]:ring-2 [&>span]:ring-white/40',
            )}
            style={style}
        >
            <span className={cn(FLOAT_TAG_CLASS, 'max-w-[200px] text-[10px]')}>
                <span className="truncate">{label}</span>
                <button
                    type="button"
                    className="shrink-0 rounded-full p-0.5 hover:bg-white/25 focus:outline-none focus-visible:ring-1 focus-visible:ring-white"
                    aria-label={removeAriaLabel}
                    onClick={(e) => {
                        e.stopPropagation();
                        onDelete();
                    }}
                >
                    <X className="h-3 w-3" />
                </button>
            </span>
        </span>
    );
}

function InteractiveMarkLayers({
    marks,
    draftRect,
    hoveredId,
    onHover,
    onSelect,
    onDelete,
    formatRefSuffix,
}: {
    marks: ImageAnnotationMark[];
    draftRect: { x1: number; y1: number; x2: number; y2: number } | null;
    hoveredId: string | null;
    onHover: (id: string | null) => void;
    onSelect: (mark: ImageAnnotationMark, clientX: number, clientY: number) => void;
    onDelete: (markId: string) => void;
    formatRefSuffix?: (mark: ImageAnnotationMark) => string | undefined;
}) {
    return (
        <>
            {marks.map((m, i) => {
                const mark = normalizeMark(m);
                const label = markLabel(mark, i, formatRefSuffix?.(mark));
                const active = hoveredId === mark.id;
                const showCaption = markHasCaption(mark);
                if (mark.kind === 'point' && mark.x != null && mark.y != null) {
                    return (
                        <React.Fragment key={mark.id}>
                            <button
                                type="button"
                                className={cn(
                                    'absolute -translate-x-1/2 -translate-y-1/2 p-2 rounded-full cursor-pointer',
                                    'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                                )}
                                style={{ left: `${mark.x}%`, top: `${mark.y}%` }}
                                onMouseEnter={() => onHover(mark.id)}
                                onMouseLeave={() => onHover(null)}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onSelect(mark, e.clientX, e.clientY);
                                }}
                                title={label}
                                aria-label={label}
                            >
                                <div className="relative pointer-events-none">
                                    {active && <span className="absolute -inset-2 rounded-full bg-primary/25" />}
                                    <span className="relative block w-4 h-4 rounded-full border-2 border-primary bg-white dark:bg-card shadow-md" />
                                    <span className={cn('absolute -top-1 -right-2', MARK_INDEX_BADGE)}>
                                        {i + 1}
                                    </span>
                                </div>
                            </button>
                            {(showCaption || active) && (
                                <MarkSpatialLabel
                                    label={label}
                                    active={active}
                                    removeAriaLabel={`Remove ${label}`}
                                    onDelete={() => onDelete(mark.id)}
                                    style={{
                                        left: `${mark.x}%`,
                                        top: `${mark.y}%`,
                                        transform: 'translate(-50%, calc(-100% - 18px))',
                                    }}
                                />
                            )}
                        </React.Fragment>
                    );
                }
                if (mark.kind === 'rect' && mark.x1 != null && mark.y1 != null && mark.x2 != null && mark.y2 != null) {
                    const left = Math.min(mark.x1, mark.x2);
                    const top = Math.min(mark.y1, mark.y2);
                    const w = Math.abs(mark.x2 - mark.x1);
                    const h = Math.abs(mark.y2 - mark.y1);
                    return (
                        <React.Fragment key={mark.id}>
                            <button
                                type="button"
                                className={cn(
                                    'absolute border-2 rounded-md cursor-pointer p-0',
                                    active ? 'border-primary bg-primary/20' : 'border-primary/90 bg-primary/12',
                                    'hover:bg-primary/18 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                                )}
                                style={{ left: `${left}%`, top: `${top}%`, width: `${w}%`, height: `${h}%` }}
                                onMouseEnter={() => onHover(mark.id)}
                                onMouseLeave={() => onHover(null)}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onSelect(mark, e.clientX, e.clientY);
                                }}
                                title={label}
                                aria-label={label}
                            />
                            <span
                                className={cn('absolute', MARK_INDEX_BADGE)}
                                style={{ left: `${left}%`, top: `${top}%`, transform: 'translate(-2px,-100%)' }}
                            >
                                {i + 1}
                            </span>
                            {(showCaption || active) && (
                                <MarkSpatialLabel
                                    label={label}
                                    active={active}
                                    removeAriaLabel={`Remove ${label}`}
                                    onDelete={() => onDelete(mark.id)}
                                    style={{
                                        left: `${left}%`,
                                        top: `${top}%`,
                                        transform: 'translate(0, calc(-100% - 8px))',
                                    }}
                                />
                            )}
                        </React.Fragment>
                    );
                }
                return null;
            })}
            {draftRect && (
                <div
                    className="absolute border-2 border-dashed border-primary bg-primary/10 rounded-md pointer-events-none"
                    style={{
                        left: `${Math.min(draftRect.x1, draftRect.x2)}%`,
                        top: `${Math.min(draftRect.y1, draftRect.y2)}%`,
                        width: `${Math.abs(draftRect.x2 - draftRect.x1)}%`,
                        height: `${Math.abs(draftRect.y2 - draftRect.y1)}%`,
                    }}
                />
            )}
        </>
    );
}

export interface ImagePreviewAnnotatorProps {
    enabled: boolean;
    filePath: string;
    projectId?: number;
    hostClassName?: string;
    presetSubmit?: { presetKey: string; promptHint: string } | null;
    onPresetConsumed?: () => void;
    aspectRatioId?: string;
    onClearAspectRatio?: () => void;
}

export default function ImagePreviewAnnotator({
    enabled,
    filePath,
    projectId,
    hostClassName = 'sally-image-preview-host',
    presetSubmit,
    onPresetConsumed,
    aspectRatioId = IMAGE_ASPECT_RATIO_DEFAULT_ID,
    onClearAspectRatio,
}: ImagePreviewAnnotatorProps) {
    const { t } = useTranslation(['base']);
    const dataContextItems = useComposerStore((s) => s.dataContextItems);
    const mergeDataContextItems = useComposerStore((s) => s.mergeDataContextItems);
    const setDataContextItems = useComposerStore((s) => s.setDataContextItems);
    const dataContextItemsRef = useRef(dataContextItems);
    dataContextItemsRef.current = dataContextItems;
    const [imgRect, setImgRect] = useState<PreviewImageRect | null>(null);
    const [pending, setPending] = useState<PendingMark | null>(null);
    const [editingMarkId, setEditingMarkId] = useState<string | null>(null);
    const [comment, setComment] = useState('');
    const [referencePaths, setReferencePaths] = useState<string[]>([]);
    const [pickerOpen, setPickerOpen] = useState(false);
    const [popoverAnchor, setPopoverAnchor] = useState({ x: 0, y: 0 });
    const pointerStart = useRef<PointerStart | null>(null);
    const [draftRect, setDraftRect] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
    const [hoveredMarkId, setHoveredMarkId] = useState<string | null>(null);

    const savedMarks = useMemo(() => {
        const item = dataContextItems?.find(
            (it) => it.type === 'image_annotation'
                && (it.data as ImageAnnotationData)?.filePath === filePath,
        );
        const raw = ((item?.data as ImageAnnotationData)?.marks ?? []) as ImageAnnotationMark[];
        return raw.map(normalizeMark);
    }, [dataContextItems, filePath]);

    const presetMarks = useMemo(
        () => savedMarks.filter((m) => m.kind === 'preset'),
        [savedMarks],
    );
    const spatialMarks = useMemo(
        () => savedMarks.filter((m) => m.kind !== 'preset'),
        [savedMarks],
    );

    const aspectRatioLabel = useMemo(() => {
        if (!aspectRatioId || aspectRatioId === IMAGE_ASPECT_RATIO_DEFAULT_ID) return null;
        const opt = IMAGE_ASPECT_RATIOS.find((o) => o.id === aspectRatioId);
        const ratio = opt?.labelKey ? t(opt.labelKey, opt.label) : (opt?.label || aspectRatioId);
        return t('base:common.image_aspect_ratio_tag', 'Ratio {{ratio}}', { ratio });
    }, [aspectRatioId, t]);

    const showAspectTag = Boolean(aspectRatioLabel);
    const showOverlay = enabled || spatialMarks.length > 0 || presetMarks.length > 0 || showAspectTag;

    const formatRefSuffix = useCallback(
        (m: ImageAnnotationMark) => {
            const n = m.referencePaths?.length || 0;
            return n > 0
                ? `· ${t('base:common.image_ref_badge', '{{count}} refs', { count: n })}`
                : undefined;
        },
        [t],
    );

    useEffect(() => {
        if (!showOverlay) {
            setImgRect(null);
            return;
        }
        return subscribePreviewImageLayout(
            () => document.querySelector(`.${hostClassName}`) as HTMLElement | null,
            setImgRect,
        );
    }, [showOverlay, hostClassName]);

    useEffect(() => {
        if (!enabled) {
            setPending(null);
            setDraftRect(null);
            pointerStart.current = null;
            setPickerOpen(false);
            if (!editingMarkId) {
                setComment('');
                setReferencePaths([]);
            }
        }
    }, [enabled, editingMarkId]);

    useEffect(() => {
        if (!presetSubmit) return;
        const mark = {
            id: uuidv4(),
            kind: 'preset' as const,
            presetKey: presetSubmit.presetKey,
            comment: presetSubmit.promptHint,
        };
        const item = mergeImageAnnotationItem(dataContextItemsRef.current, filePath, projectId, mark);
        mergeDataContextItems?.([item]);
        onPresetConsumed?.();
    }, [presetSubmit, filePath, projectId, mergeDataContextItems, onPresetConsumed]);

    const closeEditor = useCallback(() => {
        setPending(null);
        setEditingMarkId(null);
        setComment('');
        setReferencePaths([]);
    }, []);

    const commitNewMark = useCallback(() => {
        if (!pending) return;
        const text = comment.trim();
        const mark = {
            id: uuidv4(),
            kind: pending.kind,
            x: pending.x,
            y: pending.y,
            x1: pending.x1,
            y1: pending.y1,
            x2: pending.x2,
            y2: pending.y2,
            comment: text || undefined,
            referencePaths: referencePaths.length ? referencePaths : undefined,
        };
        const item = mergeImageAnnotationItem(dataContextItemsRef.current, filePath, projectId, mark);
        mergeDataContextItems?.([item]);
        closeEditor();
        setDraftRect(null);
    }, [comment, referencePaths, pending, filePath, projectId, mergeDataContextItems, closeEditor]);

    const commitEditMark = useCallback(() => {
        if (!editingMarkId) return;
        const text = comment.trim();
        const item = updateImageAnnotationMark(
            dataContextItemsRef.current,
            filePath,
            projectId,
            editingMarkId,
            {
                comment: text || undefined,
                referencePaths: referencePaths.length ? referencePaths : undefined,
            },
        );
        if (item) mergeDataContextItems?.([item]);
        closeEditor();
    }, [comment, referencePaths, editingMarkId, filePath, projectId, mergeDataContextItems, closeEditor]);

    const removeMarkById = useCallback(
        (markId: string) => {
            const item = deleteImageAnnotationMark(
                dataContextItemsRef.current,
                filePath,
                projectId,
                markId,
            );
            if (item) {
                mergeDataContextItems?.([item]);
            } else if (setDataContextItems) {
                setDataContextItems(removeImageAnnotationContext(dataContextItemsRef.current, filePath));
            }
        },
        [filePath, projectId, mergeDataContextItems, setDataContextItems],
    );

    const deleteEditingMark = useCallback(() => {
        if (!editingMarkId) return;
        removeMarkById(editingMarkId);
        closeEditor();
    }, [editingMarkId, removeMarkById, closeEditor]);

    const deleteMark = useCallback(
        (markId: string) => {
            if (editingMarkId === markId) closeEditor();
            setHoveredMarkId((h) => (h === markId ? null : h));
            removeMarkById(markId);
        },
        [editingMarkId, removeMarkById, closeEditor],
    );

    const openMarkEditor = useCallback((mark: ImageAnnotationMark, clientX: number, clientY: number) => {
        setPending(null);
        setDraftRect(null);
        pointerStart.current = null;
        setEditingMarkId(mark.id);
        setComment(mark.comment || '');
        setReferencePaths(mark.referencePaths || []);
        setPopoverAnchor({ x: clientX, y: clientY });
    }, []);

    const onPointerDown = (e: React.PointerEvent) => {
        if (!enabled || !imgRect || pending || editingMarkId) return;
        if ((e.target as HTMLElement).closest('button')) return;
        e.preventDefault();
        const p = toPercent(e.clientX, e.clientY, imgRect);
        if (!p) return;
        pointerStart.current = { clientX: e.clientX, clientY: e.clientY, x: p.x, y: p.y };
        setDraftRect({ x1: p.x, y1: p.y, x2: p.x, y2: p.y });
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: React.PointerEvent) => {
        if (!enabled || !imgRect || !pointerStart.current) return;
        const p = toPercent(e.clientX, e.clientY, imgRect);
        if (!p) return;
        setDraftRect({
            x1: pointerStart.current.x,
            y1: pointerStart.current.y,
            x2: p.x,
            y2: p.y,
        });
    };

    const onPointerUp = (e: React.PointerEvent) => {
        if (!enabled || !imgRect || !pointerStart.current) return;
        const start = pointerStart.current;
        pointerStart.current = null;
        const p = toPercent(e.clientX, e.clientY, imgRect);
        setDraftRect(null);
        if (!p) return;

        const dx = e.clientX - start.clientX;
        const dy = e.clientY - start.clientY;
        const dist = Math.hypot(dx, dy);

        if (dist < DRAG_THRESHOLD_PX) {
            setPending({
                kind: 'point',
                x: start.x,
                y: start.y,
                clientX: e.clientX,
                clientY: e.clientY,
            });
        } else {
            const x1 = Math.min(start.x, p.x);
            const y1 = Math.min(start.y, p.y);
            const x2 = Math.max(start.x, p.x);
            const y2 = Math.max(start.y, p.y);
            const wPx = (Math.abs(x2 - x1) / 100) * imgRect.width;
            const hPx = (Math.abs(y2 - y1) / 100) * imgRect.height;
            if (wPx < MIN_RECT_PX && hPx < MIN_RECT_PX) {
                setPending({
                    kind: 'point',
                    x: start.x,
                    y: start.y,
                    clientX: e.clientX,
                    clientY: e.clientY,
                });
            } else {
                setPending({
                    kind: 'rect',
                    x1,
                    y1,
                    x2,
                    y2,
                    clientX: e.clientX,
                    clientY: e.clientY,
                });
            }
        }
        setEditingMarkId(null);
        setComment('');
        setReferencePaths([]);
        setPopoverAnchor({ x: e.clientX, y: e.clientY });
    };

    const showEditor = Boolean(pending || editingMarkId);
    const anchor = pending
        ? { x: pending.clientX, y: pending.clientY }
        : popoverAnchor;

    const overlay = imgRect && (
        <div
            className="fixed"
            style={{
                zIndex: OVERLAY_Z,
                left: imgRect.left,
                top: imgRect.top,
                width: imgRect.width,
                height: imgRect.height,
            }}
        >
            {enabled && (
                <div
                    className={cn(
                        'absolute inset-0 z-0 touch-none',
                        showEditor ? 'cursor-default' : 'cursor-crosshair',
                    )}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={() => {
                        pointerStart.current = null;
                        setDraftRect(null);
                    }}
                />
            )}
            <ImageMetaTagStrip
                presetMarks={presetMarks}
                aspectRatioLabel={aspectRatioLabel}
                onDeletePreset={deleteMark}
                onClearAspectRatio={onClearAspectRatio}
            />
            <div className="absolute inset-0 z-[2] pointer-events-none [&_button]:pointer-events-auto">
                <InteractiveMarkLayers
                    marks={spatialMarks}
                    draftRect={enabled ? draftRect : null}
                    hoveredId={hoveredMarkId}
                    onHover={setHoveredMarkId}
                    onSelect={openMarkEditor}
                    onDelete={deleteMark}
                    formatRefSuffix={formatRefSuffix}
                />
            </div>
        </div>
    );

    const popoverLayer =
        showEditor &&
        createPortal(
            <div
                className="fixed w-[340px] rounded-xl border border-gray-200/90 bg-white/95 backdrop-blur-md shadow-xl dark:border-border dark:bg-card/95 p-3"
                style={{
                    zIndex: POPOVER_Z,
                    top: Math.min(anchor.y + 8, window.innerHeight - 420),
                    left: Math.min(anchor.x + 8, window.innerWidth - 360),
                }}
                onClick={(ev) => ev.stopPropagation()}
            >
                <p className="text-xs text-gray-500 dark:text-muted-foreground mb-2">
                    {editingMarkId
                        ? t('base:common.image_edit_mark', 'Edit annotation')
                        : pending?.kind === 'point'
                            ? t('base:common.image_point_mark', 'Point on image')
                            : t('base:common.image_rect_mark', 'Region on image')}
                </p>
                <Textarea
                    value={comment}
                    onChange={(ev) => setComment(ev.target.value)}
                    placeholder={t('base:common.html_annotation_placeholder', 'Add a comment…')}
                    className="min-h-[72px] text-sm mb-2 rounded-lg"
                    autoFocus
                />
                <div className="flex flex-wrap items-center gap-1.5 mb-2">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 rounded-full text-xs gap-1 px-2.5"
                        onClick={() => setPickerOpen(true)}
                    >
                        <ImagePlus className="h-3.5 w-3.5" />
                        {t('base:common.image_reference_add', 'Reference image')}
                    </Button>
                    {referencePaths.map((p) => (
                        <span
                            key={p}
                            title={p}
                            className="inline-flex items-center gap-1 max-w-[190px] h-7 px-2 rounded-full border border-gray-200 dark:border-border bg-gray-50 dark:bg-secondary text-xs text-gray-600 dark:text-foreground"
                        >
                            <span className="truncate">{p.split('/').pop() || p}</span>
                            <button
                                type="button"
                                aria-label={t('base:common.image_reference_remove', 'Remove reference')}
                                onClick={() => setReferencePaths((prev) => prev.filter((x) => x !== p))}
                            >
                                <X className="h-3 w-3 text-gray-400 hover:text-gray-600 dark:hover:text-foreground" />
                            </button>
                        </span>
                    ))}
                </div>
                <div className="flex justify-between gap-2">
                    {editingMarkId ? (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="rounded-lg text-destructive border-destructive/40 hover:bg-destructive/10"
                            onClick={deleteEditingMark}
                        >
                            <Trash2 className="h-3.5 w-3.5 mr-1" />
                            {t('base:common.delete', 'Delete')}
                        </Button>
                    ) : (
                        <span />
                    )}
                    <div className="flex gap-2">
                        <Button type="button" variant="outline" size="sm" className="rounded-lg" onClick={closeEditor}>
                            {t('base:common.cancel', 'Cancel')}
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            className="rounded-lg"
                            onClick={editingMarkId ? commitEditMark : commitNewMark}
                        >
                            {editingMarkId
                                ? t('base:common.save', 'Save')
                                : t('base:common.add_to_context', 'Add to context')}
                        </Button>
                    </div>
                </div>
            </div>,
            document.body,
        );

    if (!showOverlay && !showEditor) return null;

    return (
        <>
            {overlay && createPortal(overlay, document.body)}
            {popoverLayer}
            {pickerOpen && (
                <ProjectFilePickerDialog
                    open={pickerOpen}
                    onOpenChange={setPickerOpen}
                    imageOnly
                    confirmLabel={t('base:common.image_reference_pick_confirm', 'Add as reference')}
                    onPick={(paths) => {
                        setReferencePaths((prev) => Array.from(new Set([...prev, ...paths])));
                    }}
                />
            )}
        </>
    );
}
