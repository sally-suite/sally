import React, { useEffect, useMemo, useRef, useState } from 'react';
import Message from '../message';
import AgentProcessBlock from 'chat-list/components/agent-process-block';
import { groupMessagesForRender } from 'chat-list/utils/group-messages-for-render';
import { IChatMessage } from 'chat-list/types/message';
import { cn } from 'chat-list/lib/utils';
import { ChevronsDown } from 'lucide-react';
import { throttle } from 'chat-list/utils/common';
import { getLocalStore, setLocalStore } from 'chat-list/local/local';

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
}

function getToBottom(el: HTMLElement) {
    return el.scrollHeight - el.scrollTop - el.offsetHeight;
}

function isNearBottom(el: HTMLElement, n: number) {
    const offsetHeight = Math.max(el.offsetHeight, 50);
    return getToBottom(el) < offsetHeight * n;
}

const MessageList = React.memo<MessageListProps>(({ className = '', messages = [], renderMessageContent = () => null, shouldForceScrollOnMessage, listPrefix, onScrollNearTop, historyScrollLockRef, groupProcessView = true }: MessageListProps) => {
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
            {renderItems.map((item, index) => {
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
