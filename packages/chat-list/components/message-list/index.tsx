import React, { useEffect, useMemo, useRef, useState } from 'react';
import Message from '../message';
import AgentProcessBlock from 'chat-list/components/agent-process-block';
import { groupMessagesForRender } from 'chat-list/utils/group-messages-for-render';
import { IChatMessage } from 'chat-list/types/message';
import { cn } from 'chat-list/lib/utils';
import { ChevronsDown } from 'lucide-react';
import { throttle } from 'chat-list/utils/common';
import { getLocalStore, setLocalStore } from 'chat-list/local/local';
import { useTranslation } from 'react-i18next';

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

    // Keep the viewport stable while expanding at the top: compensate the
    // scroll offset by the height delta (same anchor approach as the
    // document-room history prepend).
    useLayoutEffect(() => {
        const anchor = expandAnchorRef.current;
        if (!anchor) return;
        expandAnchorRef.current = null;
        const el = wrapper.current;
        if (!el) return;
        el.scrollTop = anchor.scrollTop + (el.scrollHeight - anchor.scrollHeight);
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
        <div
            className={cn('message-list pb-28 relative', className)}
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
            {visibleItems.map((item, index) => {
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
    );
});

MessageList.displayName = 'MessageList';

export default MessageList;
