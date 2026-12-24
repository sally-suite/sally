import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Message from '../message';
import AgentProcessBlock from 'chat-list/components/agent-process-block';
import { groupMessagesForRender } from 'chat-list/utils/group-messages-for-render';
import { IChatMessage } from 'chat-list/types/message';
import { cn } from 'chat-list/lib/utils';
import { ChevronsDown } from 'lucide-react';
import { throttle } from 'chat-list/utils/common';
import { getLocalStore, setLocalStore } from 'chat-list/local/local';
import { useTranslation } from 'react-i18next';
import { UserMessageNav, type UserMessageNavEntry } from './user-message-nav';

interface MessageListProps {
    className?: string;
    messages: IChatMessage[];
    renderMessageContent?: (content: IChatMessage) => React.ReactNode;
    /** Default: user messages with position right force scroll (legacy). Override for document room. */
    shouldForceScrollOnMessage?: (message: IChatMessage) => boolean;
    /** Rendered at the top inside the scroll container (e.g. load older history). */
    listPrefix?: React.ReactNode;
    /** Fired when user scrolls near the top of the list (scrollTop below threshold). */
    onScrollNearTop?: (nearTop: boolean) => void;
    /**
     * When `'restore'`, skip auto scroll-to-bottom on lastMessage updates while prepending history.
     * Parent sets `'restore'` before prepend and clears after useLayoutEffect anchor fix.
     */
    historyScrollLockRef?: React.MutableRefObject<'idle' | 'restore'>;
    groupProcessView?: boolean;
    /**
     * Render windowing (default on): only the tail RENDER_WINDOW items mount
     * as full DOM; earlier items render as a "show earlier messages" placeholder
     * that expands progressively when clicked or when the user scrolls near the
     * top. Turn off when the parent already pages history (document room).
     */
    virtualize?: boolean;
}

/** Items mounted as full DOM at the tail of the list; older items stay collapsed. */
const RENDER_WINDOW = 60;
/** Items added to the mounted window each time the top is expanded. */
const RENDER_WINDOW_STEP = 60;

function getToBottom(el: HTMLElement) {
    return el.scrollHeight - el.scrollTop - el.offsetHeight;
}

function isNearBottom(el: HTMLElement, n: number) {
    const offsetHeight = Math.max(el.offsetHeight, 50);
    return getToBottom(el) < offsetHeight * n;
}

const MessageList = React.memo<MessageListProps>(({ className = '', messages = [], renderMessageContent = () => null, shouldForceScrollOnMessage, listPrefix, onScrollNearTop, historyScrollLockRef, groupProcessView = true, virtualize = true }: MessageListProps) => {
    const { t } = useTranslation('base');
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const wrapper = useRef(null);
    const [showBackBottom, setShowBackBottom] = useState(false);
    const [newCount, setNewCount] = useState(0);
    const newCountRef = useRef(newCount);
    const followBottomRef = useRef(true);
    const programmaticScrollUntilRef = useRef(0);
    const [activeNavIdx, setActiveNavIdx] = useState<number | null>(null);
    const rafActiveRef = useRef<number | null>(null);

    const renderItems = useMemo(
        () => (
            groupProcessView
                ? groupMessagesForRender(messages)
                : messages.map((m) => ({ kind: 'message' as const, message: m }))
        ),
        [messages, groupProcessView],
    );

    // Render windowing: `null` = show only the tail RENDER_WINDOW items;
    // expanding at the top converts it to an explicit count so earlier
    // messages mount progressively instead of all at once.
    const [windowCount, setWindowCount] = useState<number | null>(null);
    const expandAnchorRef = useRef<{ scrollTop: number; scrollHeight: number } | null>(null);
    const prevFirstKeyRef = useRef<string | null>(null);
    const prevLenRef = useRef(0);

    const firstItemKey = renderItems.length
        ? (renderItems[0].kind === 'process' ? renderItems[0].id : String(renderItems[0].message._id ?? ''))
        : '';

    const visibleItems = useMemo(() => {
        if (!virtualize) return renderItems;
        const count = windowCount ?? RENDER_WINDOW;
        const start = Math.max(0, renderItems.length - count);
        return start > 0 ? renderItems.slice(start) : renderItems;
    }, [renderItems, windowCount, virtualize]);
    const hiddenCount = renderItems.length - visibleItems.length;

    // Session switch (first item key changes) or message shrink → collapse
    // back to the tail window so a long prior session cannot leak mounts in.
    useEffect(() => {
        if (!virtualize) return;
        const switched = prevFirstKeyRef.current !== null && prevFirstKeyRef.current !== firstItemKey;
        const shrank = renderItems.length < prevLenRef.current;
        prevFirstKeyRef.current = firstItemKey;
        prevLenRef.current = renderItems.length;
        if (switched || shrank) {
            expandAnchorRef.current = null;
            setWindowCount(null);
        }
    }, [firstItemKey, renderItems.length, virtualize]);

    const expandWindow = () => {
        if (hiddenCount <= 0) return;
        const el = wrapper.current;
        if (el) {
            expandAnchorRef.current = { scrollTop: el.scrollTop, scrollHeight: el.scrollHeight };
        }
        setWindowCount((c) => (c ?? RENDER_WINDOW) + RENDER_WINDOW_STEP);
    };

    // User message navigator: entries derived from the grouped render items
    // (data layer — covers the whole session even when outside the window).
    const navEntries = useMemo(() => {
        const list: UserMessageNavEntry[] = [];
        renderItems.forEach((item, index) => {
            if (item.kind !== 'message' || item.message.role !== 'user') return;
            const id = item.message._id;
            if (!id) return;
            const excerpt = String(item.message.content ?? item.message.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
            list.push({ id: String(id), index, excerpt });
        });
        return list;
    }, [renderItems]);

    // rAF-throttled: pick the nav entry whose message row spans (or is nearest
    // to) the scroll container's vertical centre and highlight it on the rail.
    const updateActiveNavFromScroll = useCallback(() => {
        if (rafActiveRef.current != null) return;
        rafActiveRef.current = requestAnimationFrame(() => {
            rafActiveRef.current = null;
            const el = wrapper.current;
            if (!el || navEntries.length === 0) return;
            const centerAbs = el.scrollTop + el.clientHeight / 2;

            const mounted: { id: string; top: number; bottom: number }[] = [];
            el.querySelectorAll('[data-message-id]').forEach((node) => {
                const h = node as HTMLElement;
                const top = h.offsetTop;
                mounted.push({ id: h.dataset.messageId!, top, bottom: top + h.offsetHeight });
            });
            if (mounted.length === 0) return;

            let best = mounted.find((m) => m.top <= centerAbs && m.bottom >= centerAbs);
            if (!best) {
                let minDist = Infinity;
                for (const m of mounted) {
                    const d = Math.abs((m.top + m.bottom) / 2 - centerAbs);
                    if (d < minDist) {
                        minDist = d;
                        best = m;
                    }
                }
            }

            const idx = navEntries.findIndex((e) => e.id === best!.id);
            if (idx >= 0) setActiveNavIdx(idx);
        });
    }, [navEntries]);

    // Smooth-scroll to a mounted message row and flash-highlight it. The flash
    // reuses the existing doc-room highlight keyframes; class toggling is pure
    // DOM so it never triggers a React re-render.
    const scrollToNavTarget = (entry: UserMessageNavEntry) => {
        const el = wrapper.current;
        if (!el) return;
        const target = el.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(entry.id)}"]`);
        if (!target) return;
        programmaticScrollUntilRef.current = Date.now() + 600;
        const top = Math.max(0, target.offsetTop - 24);
        followBottomRef.current = (el.scrollHeight - top - el.offsetHeight) < 50;
        el.scrollTo({ top, behavior: 'smooth' });
        target.classList.remove('doc-room-message-flash');
        void target.offsetWidth;
        target.classList.add('doc-room-message-flash');
        window.setTimeout(() => target.classList.remove('doc-room-message-flash'), 1300);
    };

    // Navigate to a user message even when it sits inside the collapsed window:
    // expand the window to cover it (+10 items of headroom above the target),
    // then scroll in the windowCount layout effect below.
    const pendingNavRef = useRef<UserMessageNavEntry | null>(null);
    const navigateToEntry = (entry: UserMessageNavEntry) => {
        const el = wrapper.current;
        if (!el) return;
        if (el.querySelector(`[data-message-id="${CSS.escape(entry.id)}"]`)) {
            scrollToNavTarget(entry);
            return;
        }
        pendingNavRef.current = entry;
        setWindowCount((c) => Math.max(c ?? RENDER_WINDOW, renderItems.length - entry.index + 10));
    };

    // Keep the viewport stable while expanding at the top: compensate the
    // scroll offset by the height delta (same anchor approach as the
    // document-room history prepend). After an expansion triggered by the
    // navigator, scroll to the pending target.
    useLayoutEffect(() => {
        const anchor = expandAnchorRef.current;
        if (anchor) {
            expandAnchorRef.current = null;
            const el = wrapper.current;
            if (el) {
                el.scrollTop = anchor.scrollTop + (el.scrollHeight - anchor.scrollHeight);
            }
        }
        const pending = pendingNavRef.current;
        if (pending) {
            pendingNavRef.current = null;
            scrollToNavTarget(pending);
        }
    }, [windowCount]);

    const lastMessage = messages[messages.length - 1];
    const lastMessageScrollKey = lastMessage
        ? `${lastMessage._id}|${lastMessage.role}|${String(lastMessage.content ?? lastMessage.text ?? '').length}`
        : '';
    const clearBackBottom = () => {
        setNewCount(0);
        setShowBackBottom(false);
    };
    const checkShowBottomRef = useRef(
        throttle((el: HTMLElement) => {
            setLocalStore('scoll-position', el.scrollTop);
            if (isNearBottom(el, 1)) {
                if (newCountRef.current) {
                    if (isNearBottom(el, 0.5)) {
                        clearBackBottom();
                    }
                } else {
                    setShowBackBottom(false);
                }
            } else {
                setShowBackBottom(true);
            }
        }),
    );

    // Instant scroll-to-bottom (no smooth): avoids fighting user gestures; only when followBottom is true.
    const scrollToBottom = throttle(() => {
        if (!followBottomRef.current) {
            return;
        }
        if (!wrapper.current) {
            return;
        }
        programmaticScrollUntilRef.current = Date.now() + 120;
        wrapper.current.scrollTop = wrapper.current.scrollHeight;
    }, 300);

    const handleScroll = (e: React.UIEvent<HTMLDivElement, UIEvent>) => {
        checkShowBottomRef.current(e.target);
        updateActiveNavFromScroll();

        const el = e.target as HTMLElement;
        // Near the top with collapsed items → expand the next window slice.
        if (hiddenCount > 0 && el.scrollTop < 72) {
            expandWindow();
        }
        onScrollNearTop?.(el.scrollTop < 72);
        const isProgrammatic = Date.now() < programmaticScrollUntilRef.current;
        const distanceFromBottom = el.scrollHeight - el.scrollTop - el.offsetHeight;
        if (!isProgrammatic) {
            if (distanceFromBottom < 50) {
                followBottomRef.current = true;
            } else if (distanceFromBottom > 120) {
                followBottomRef.current = false;
            }
        }
    };

    const handleUserScrollUp = () => {
        followBottomRef.current = false;
    };

    const forceScrollToBottom = () => {
        followBottomRef.current = true;
        programmaticScrollUntilRef.current = Date.now() + 120;
        if (wrapper.current) {
            wrapper.current.scrollTop = wrapper.current.scrollHeight;
        }
    };

    const showNewMessage = () => {
        forceScrollToBottom();

        setTimeout(() => {
            setShowBackBottom(false);
        }, 300);
    };

    useEffect(() => {
        if (!lastMessage || !wrapper.current) {
            return;
        }
        if (historyScrollLockRef?.current === 'restore') {
            return;
        }
        const el = wrapper.current;
        const distanceFromBottom = el.scrollHeight - el.scrollTop - el.offsetHeight;
        const nearBottom = distanceFromBottom < 80;

        const forceOwnScroll = shouldForceScrollOnMessage
            ? shouldForceScrollOnMessage(lastMessage)
            : lastMessage.position === 'right';
        if (forceOwnScroll) {
            forceScrollToBottom();
            setShowBackBottom(false);
        } else if (nearBottom && followBottomRef.current) {
            scrollToBottom();
            setShowBackBottom(false);
        } else {
            if (!nearBottom) {
                followBottomRef.current = false;
            }
            setNewCount((c) => c + 1);
            setShowBackBottom(true);
        }
    }, [lastMessageScrollKey, shouldForceScrollOnMessage]);

    useEffect(() => {
        newCountRef.current = newCount;
    }, [newCount]);

    // navEntries change (session switch, history prepend) invalidates the old
    // active index — reset and recompute once layout settles. The cleanup must
    // also null rafActiveRef, otherwise a cancelled rAF blocks all later updates.
    useEffect(() => {
        setActiveNavIdx(null);
        updateActiveNavFromScroll();
        return () => {
            if (rafActiveRef.current != null) {
                window.cancelAnimationFrame(rafActiveRef.current);
                rafActiveRef.current = null;
            }
        };
    }, [updateActiveNavFromScroll]);

    useEffect(() => {
        const scrollTop = getLocalStore('scoll-position');
        if (scrollTop) {
            wrapper.current?.scrollTo({
                top: scrollTop,
                behavior: 'auto'
            });
        }
    }, []);

    return (
        <div className={cn('relative flex flex-col min-h-0', className)}>
            <div
                className="message-list pb-28 relative flex-1 min-h-0 overflow-y-auto"
                ref={wrapper}
                data-selection-toolbar=""
                onScroll={handleScroll}
                onWheel={(e) => {
                    if (e.deltaY < 0) {
                        handleUserScrollUp();
                    }
                }}
                onTouchStart={handleUserScrollUp}
                onKeyDown={(e) => {
                    if (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'Home') {
                        handleUserScrollUp();
                    }
                }}
            >
                {listPrefix}
                {hiddenCount > 0 && (
                    <div className="flex justify-center py-2">
                        <button
                            type="button"
                            className="rounded-full border border-border bg-background px-3 py-1 text-[11px] text-muted-foreground hover:text-foreground hover:bg-muted/40"
                            onClick={expandWindow}
                        >
                            {t('chat.earlier_messages', { count: hiddenCount })}
                        </button>
                    </div>
                )}
                {visibleItems.map((item, i) => {
                    // Key fallback uses the ABSOLUTE index in renderItems: the
                    // slice-local index shifts every time the window slides
                    // (items appended / collapsed), which would remount
                    // _id-less messages (e.g. streaming bubbles) mid-stream.
                    const index = hiddenCount + i;
                    if (item.kind === 'process') {
                        return (
                            <div key={item.id} className="message left transition-[transform,opacity] duration-300 ease-out translate-y-0 opacity-100">
                                <div className="message-main">
                                    <AgentProcessBlock messages={item.messages} />
                                </div>
                            </div>
                        );
                    }
                    const message = item.message;
                    return (
                        <Message
                            key={message._id || `msg-${index}`}
                            message={message}
                            timestamp={message.createdAt + ''}
                            renderMessageContent={renderMessageContent}
                        />
                    );
                })}
                <div ref={messagesEndRef} />
                {
                    showBackBottom && (
                        <div className=' rounded-full border w-8 h-8 z-20 shrink-0  sticky left-1/2 -bottom-24 -translate-x-1/2 flex items-center justify-center bg-white shadow-md cursor-pointer' onClick={showNewMessage}>
                            <ChevronsDown height={16} width={16} className='text-gray-500' />
                        </div>
                    )
                }
            </div>
            {virtualize && navEntries.length > 1 && (
                <UserMessageNav entries={navEntries} onNavigate={navigateToEntry} activeIndex={activeNavIdx} />
            )}
        </div>
    );
});

MessageList.displayName = 'MessageList';

export default MessageList;
