import { MathfieldElement } from 'mathlive';
import 'mathlive/fonts.css';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { Button } from '../ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';

interface MathEditorDialogProps {
    open: boolean;
    /** 初始 LaTeX 源码 */
    initialValue?: string;
    onConfirm: (latex: string) => void;
    onCancel: () => void;
}

/**
 * 判断交互目标是否在 MathLive 虚拟键盘内。
 * 键盘挂在 document.body 上（弹窗内容之外），会被 Radix Dialog 当成
 * "点击外部"而关闭弹窗，需要单独豁免。
 */
const isInsideVirtualKeyboard = (target: EventTarget | null): boolean => {
    if (!(target instanceof Element)) return false;
    // 键盘根元素：div.ML__keyboard（内部为 MLK__plate / MLK__keycap 等）
    if (target.closest('.ML__keyboard')) return true;
    const kb = (window as any).mathVirtualKeyboard;
    const container = kb?.container;
    return Boolean(
        kb?.visible &&
        container &&
        container !== window.document.body &&
        target.ownerDocument &&
        container.contains(target),
    );
};

/**
 * MathLive 可视化公式编辑弹窗。
 *
 * 实现方式参考 components/markdown/math-live.tsx，但改为命令式创建
 * MathfieldElement 实例（new MathfieldElement() + appendChild + 原生事件监听），
 * 规避 React 18 对自定义元素的 upgrade / 合成事件时机问题
 * （React 19 才正式支持 custom element 的属性与事件绑定）。
 *
 * 快捷键：Esc 取消，Ctrl/Cmd+Enter 确认。
 */
export default function MathEditorDialog({ open, initialValue = '', onConfirm, onCancel }: MathEditorDialogProps) {
    const [value, setValue] = useState(initialValue);
    const [fallback, setFallback] = useState(false);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mfRef = useRef<MathfieldElement | null>(null);
    // eslint-disable-next-line @typescript-eslint/no-empty-function
    const confirmRef = useRef<() => void>(() => { });

    // Radix Portal 的容器可能晚于 effect 挂载：用 ref 回调，
    // 容器真正出现在 DOM 的那一刻再把 mathfield 插进去
    const attachContainer = useCallback((el: HTMLDivElement | null) => {
        containerRef.current = el;
        const mf = mfRef.current;
        if (el && mf && mf.parentElement !== el) {
            el.innerHTML = '';
            el.appendChild(mf);
            console.log('[MathEditorDialog] field appended via container ref');
            try {
                mf.focus();
            } catch { /* ignore */ }
        }
    }, []);

    useEffect(() => {
        if (!open) return;
        let disposed = false;
        let fallbackTimer = 0;

        setValue(initialValue);
        setFallback(false);

        const commit = () => {
            const mf = mfRef.current;
            const next = mf && typeof mf.value === 'string' && mf.value.length > 0 ? mf.value : value;
            onConfirm(next);
        };
        confirmRef.current = commit;

        const attachField = () => {
            let mf: MathfieldElement | null = null;
            console.log('[MathEditorDialog] opening with latex:', JSON.stringify(initialValue));
            try {
                // 0.107 起 virtualKeyboardMode 更名为 mathVirtualKeyboardPolicy
                mf = new MathfieldElement({ mathVirtualKeyboardPolicy: 'auto' });
            } catch (e) {
                console.error('[MathEditorDialog] MathfieldElement constructor failed:', e);
                return false;
            }

            const onInput = () => setValue(mf!.value);
            const onMount = () => {
                // 挂载后确保初始值已进入字段（deferred state 的双保险）
                try {
                    console.log('[MathEditorDialog] mount event, field value:', JSON.stringify(mf!.value));
                    if (mf!.value !== initialValue) mf!.value = initialValue;
                    mf!.focus();
                } catch (e) {
                    console.warn('[MathEditorDialog] set value on mount failed:', e);
                }
            };
            const onKeydown = (e: KeyboardEvent) => {
                if (e.key === 'Escape') {
                    e.stopPropagation();
                    onCancel();
                } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.stopPropagation();
                    commit();
                }
            };
            mf.addEventListener('input', onInput);
            mf.addEventListener('mount', onMount);
            mf.addEventListener('keydown', onKeydown);

            try {
                mf.value = initialValue;
                console.log('[MathEditorDialog] pre-mount value set:', JSON.stringify(mf.value));
            } catch (e) {
                console.warn('[MathEditorDialog] pre-mount set value failed:', e);
            }
            mf.classList.add('sally-mathfield');
            mfRef.current = mf;

            if (containerRef.current) {
                attachContainer(containerRef.current);
            } else {
                console.log('[MathEditorDialog] container not mounted yet, wait for ref callback');
            }

            // 若字段在挂载后仍未 upgrade（shadow 未建立），降级为文本框
            fallbackTimer = window.setTimeout(() => {
                if (disposed) return;
                const upgraded = mf!.shadowRoot && mf!.shadowRoot.childElementCount > 0;
                console.log('[MathEditorDialog] 800ms check, upgraded:', Boolean(upgraded),
                    'shadowChildren:', mf!.shadowRoot?.childElementCount,
                    'fieldValue:', JSON.stringify(mf!.value));
                if (!upgraded) {
                    setFallback(true);
                }
            }, 800);
            return true;
        };

        const ok = attachField();
        if (!ok && !disposed) {
            setFallback(true);
        }

        return () => {
            disposed = true;
            window.clearTimeout(fallbackTimer);
            const mf = mfRef.current;
            if (mf) {
                mf.remove();
                mfRef.current = null;
            }
            if (containerRef.current) {
                containerRef.current.innerHTML = '';
            }
        };
    }, [open]);

    const confirm = () => confirmRef.current();

    return (
        <Dialog open={open} onOpenChange={(o) => { if (!o) onCancel(); }}>
            <DialogContent
                className="max-w-2xl"
                hideHeaderClose={true}
                // 点击 MathLive 虚拟键盘不算"外部交互"，不能关闭弹窗
                onPointerDownOutside={(e) => {
                    if (isInsideVirtualKeyboard(e.target as Element)) {
                        e.preventDefault();
                    }
                }}
                onFocusOutside={(e) => {
                    if (isInsideVirtualKeyboard(e.target as Element)) {
                        e.preventDefault();
                    }
                }}
            >
                <DialogTitle className="sr-only">Formula editor</DialogTitle>
                <DialogDescription className="sr-only">Edit the LaTeX source of this formula</DialogDescription>
                <style>{`
                    .sally-mathfield {
                        font-size: 18px;
                        width: 100%;
                        min-height: 90px;
                        border: 1px solid #d1d5db;
                        border-radius: 6px;
                        padding: 10px 12px;
                    }
                    .dark .sally-mathfield {
                        border-color: #475569;
                        color: #e2e8f0;
                    }
                    .sally-mathfield:focus-within {
                        outline: 2px solid #3b82f6;
                    }
                    .sally-mathfield::part(menu-toggle) {
                        display: none;
                    }
                    .sally-mathfield-fallback {
                        width: 100%;
                        min-height: 110px;
                        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
                        font-size: 14px;
                        line-height: 1.6;
                        border: 1px solid #d1d5db;
                        border-radius: 6px;
                        padding: 10px 12px;
                        resize: vertical;
                        outline: none;
                    }
                    .dark .sally-mathfield-fallback {
                        border-color: #475569;
                        background: transparent;
                        color: #e2e8f0;
                    }
                    .sally-mathfield-fallback:focus {
                        border-color: #3b82f6;
                    }
                `}</style>
                <div className="py-3 flex flex-col gap-3">
                    {fallback ? (
                        <textarea
                            className="sally-mathfield-fallback"
                            value={value}
                            onChange={(e) => setValue(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                    e.stopPropagation();
                                    onCancel();
                                } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                                    e.preventDefault();
                                    confirm();
                                }
                            }}
                            placeholder="LaTeX, e.g. \\frac{a^m}{a^n}"
                            autoFocus
                        />
                    ) : (
                        /* mathfield 由 effect 创建，容器 ref 回调负责插入 DOM */
                        <div ref={attachContainer} />
                    )}
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-gray-400 dark:text-muted-foreground">
                            LaTeX · Esc to cancel · Ctrl/⌘+Enter to confirm
                        </span>
                        <div className="flex items-center gap-2">
                            <Button variant="outline" size="sm" onClick={onCancel}>
                                <X className="w-4 h-4 mr-1" />
                                Cancel
                            </Button>
                            <Button variant="default" size="sm" onClick={confirm}>
                                <Check className="w-4 h-4 mr-1" />
                                OK
                            </Button>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
