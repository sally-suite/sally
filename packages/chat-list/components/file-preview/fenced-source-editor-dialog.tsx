import React, { useEffect, useState } from 'react';
import { Button } from '../ui/button';
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogTitle } from '../ui/dialog';
import { X } from 'lucide-react';
import { Textarea } from '../ui/textarea';

export interface FencedSourceEditorDialogProps {
    open: boolean;
    title: string;
    placeholder?: string;
    dialogClassName?: string;
    initialValue?: string;
    onConfirm: (source: string) => void;
    onCancel: () => void;
}

export default function FencedSourceEditorDialog({
    open,
    title,
    placeholder,
    dialogClassName = 'sally-fenced-source-dialog',
    initialValue = '',
    onConfirm,
    onCancel,
}: FencedSourceEditorDialogProps) {
    const [value, setValue] = useState(initialValue);

    useEffect(() => {
        if (open) setValue(initialValue);
    }, [open, initialValue]);

    useEffect(() => {
        if (!open) return;
        const overlays = document.querySelectorAll('.mc-dialog-overlay');
        const overlay = overlays[overlays.length - 1];
        const prev = overlay instanceof HTMLElement ? overlay.style.zIndex : '';
        if (overlay instanceof HTMLElement) overlay.style.zIndex = '199';
        return () => {
            if (overlay instanceof HTMLElement) overlay.style.zIndex = prev;
        };
    }, [open]);

    const stopEditorPointer = (e: React.MouseEvent | React.PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
    };

    return (
        <Dialog open={open} onOpenChange={(next) => { if (!next) onCancel(); }}>
            <DialogContent
                className={`${dialogClassName} w-[min(92vw,36rem)] gap-3 z-[200]`}
                hideHeaderClose
                aria-describedby={undefined}
                onPointerDownOutside={(e) => e.preventDefault()}
                onInteractOutside={(e) => e.preventDefault()}
                onOpenAutoFocus={(e) => {
                    e.preventDefault();
                    requestAnimationFrame(() => {
                        const ta = document.querySelector(`.${dialogClassName} textarea`);
                        if (ta instanceof HTMLTextAreaElement) ta.focus();
                    });
                }}
            >
                <DialogTitle className="text-base">{title}</DialogTitle>
                <DialogClose asChild>
                    <button
                        type="button"
                        className="absolute right-4 top-4 rounded-sm opacity-70 hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring"
                        aria-label="Close"
                        onMouseDown={stopEditorPointer}
                        onClick={(e) => {
                            e.stopPropagation();
                            onCancel();
                        }}
                    >
                        <X className="h-4 w-4" />
                    </button>
                </DialogClose>
                <Textarea
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    className="min-h-[200px] font-mono text-[0.8125rem] leading-relaxed"
                    placeholder={placeholder}
                    spellCheck={false}
                    onMouseDown={stopEditorPointer}
                    onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                            e.preventDefault();
                            onConfirm(value);
                        }
                        if (e.key === 'Escape') {
                            e.preventDefault();
                            onCancel();
                        }
                    }}
                />
                <DialogFooter className="gap-2 sm:gap-2">
                    <Button
                        type="button"
                        variant="ghost"
                        onMouseDown={stopEditorPointer}
                        onClick={(e) => {
                            e.stopPropagation();
                            onCancel();
                        }}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        onMouseDown={stopEditorPointer}
                        onClick={(e) => {
                            e.stopPropagation();
                            onConfirm(value);
                        }}
                    >
                        Apply
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
