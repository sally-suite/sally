// MessageList.tsx
import React, { useEffect, useRef, useState } from 'react';
import Message from '../message';
import { IChatMessage } from 'chat-list/types/message';
import { cn } from 'chat-list/lib/utils';
import { ChevronsDown } from 'lucide-react';
import { throttle } from 'chat-list/utils/common';
import { getLocalStore, setLocalStore } from 'chat-list/local/local';

interface MessageListProps {
    className?: string;
    messages: IChatMessage[];
    renderMessageContent?: (content: IChatMessage) => React.ReactNode;
}

function getToBottom(el: HTMLElement) {
    return el.scrollHeight - el.scrollTop - el.offsetHeight;
}

function isNearBottom(el: HTMLElement, n: number) {
    const offsetHeight = Math.max(el.offsetHeight, 50);
    return getToBottom(el) < offsetHeight * n;
}

function isDivNearBottom(targetDiv: HTMLElement) {

    // 判断滚动条是否接近底部（可以根据实际情况调整阈值，比如设为10）
    const threshold = 600;
    return targetDiv.scrollHeight - targetDiv.scrollTop <= targetDiv.clientHeight + threshold;
}


const MessageList = React.memo<MessageListProps>(({ className = '', messages = [], renderMessageContent = () => null }: MessageListProps) => {
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const wrapper = useRef(null);
    const [showBackBottom, setShowBackBottom] = useState(false);
    const [newCount, setNewCount] = useState(0);
    const newCountRef = useRef(newCount);
    // 用户是否想跟随底部：向上滚动即 false，贴底/点按钮/自己发消息时恢复 true
    const followBottomRef = useRef(true);
    // 最近一次程序滚动的时间窗口，用于区分程序滚动和用户滚动
    const programmaticScrollUntilRef = useRef(0);

    const lastMessage = messages[messages.length - 1];
    const clearBackBottom = () => {
        setNewCount(0);
        setShowBackBottom(false);
    };
    const checkShowBottomRef = useRef(
        throttle((el: HTMLElement) => {
            setLocalStore('scoll-position', el.scrollTop);
            if (isNearBottom(el, 1)) {
                if (newCountRef.current) {
                    // 如果有新消息，离底部0.5屏-隐藏提示
                    if (isNearBottom(el, 0.5)) {
                        clearBackBottom();
                    }
                } else {
                    setShowBackBottom(false);
                }
            } else {
                // 3屏+显示回到底部
                setShowBackBottom(true);
            }
        }),
    );

    // 即时钉底：不用 smooth，避免动画与用户手势叠加冲突；
    // 仅在用户想跟随时生效，避免节流队列中的"残留子弹"把用户拽回底部
    const scrollToBottom = throttle(() => {
        if (!followBottomRef.current) {
            return;
        }
        if (!wrapper.current) {
            return;
        }
        // 标记这是程序滚动，scroll 事件中不要据此恢复跟随
        programmaticScrollUntilRef.current = Date.now() + 120;
        wrapper.current.scrollTop = wrapper.current.scrollHeight;
    }, 300);

    const handleScroll = (e: React.UIEvent<HTMLDivElement, UIEvent>) => {
        checkShowBottomRef.current(e.target);

        const el = e.target as HTMLElement;
        const isProgrammatic = Date.now() < programmaticScrollUntilRef.current;
        // 仅当用户真正贴底（且不是程序滚动）时才恢复跟随，
        // 宽松阈值会在上滚初期反复恢复跟随，导致"划不动"
        if (!isProgrammatic && el.scrollHeight - el.scrollTop - el.offsetHeight < 50) {
            followBottomRef.current = true;
        }
        // if (onScroll) {
        //   onScroll(e);
        // }
    };

    // 用户主动向上滚动（滚轮/触摸/键盘），立即脱离自动跟随
    const handleUserScrollUp = () => {
        followBottomRef.current = false;
    };

    // 强制回底（用户主动行为）：绕过节流，立即执行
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
        // if (!wrapper.current) {
        //     return;
        // }
        if (!lastMessage) {
            return;
        }
        if (lastMessage.position === 'right') {
            // console.log('right')
            // 自己发的消息，强制跟随并滚动到底部
            forceScrollToBottom();
            setShowBackBottom(false);
        } else if (followBottomRef.current) {
            // 用户想跟随底部时才自动滚动，流式输出期间向上滚动不会被拉回
            scrollToBottom();
            setShowBackBottom(false);
        } else if (isNearBottom(wrapper.current, 1)) {
            // 用户没主动脱离且恰好在底部附近（如惯性滚动结束），跟随
            scrollToBottom();
            setShowBackBottom(false);
        } else {
            setNewCount((c) => c + 1);
            setShowBackBottom(true);
        }
        // console.log(lastMessage)
        // scrollToBottom();
    }, [lastMessage]);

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
            onScroll={handleScroll}
            onWheel={(e) => {
                // deltaY < 0 表示向上滚动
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
            {messages.map((message, index) => (
                <Message
                    key={index}
                    message={message}
                    timestamp={message.createdAt + ''}
                    renderMessageContent={renderMessageContent}
                />
            ))}
            <div ref={messagesEndRef} />
            {
                showBackBottom && (
                    <div className=' rounded-full border w-8 h-8 z-20 shrink-0  sticky left-1/2 -bottom-24 -translate-x-1/2 flex items-center justify-center bg-white shadow-md cursor-pointer' onClick={showNewMessage}>
                        <ChevronsDown height={16} width={16} className='text-gray-500' />
                    </div>
                )
            }
            {/* {
                messages.length >= 1 && (
                    <div className='float-button z-10' onClick={clearMessages}>
                        <Tooltip tip="Clean up messages and start new chat">
                            <span className='ml-1'>
                                {t('base:common.new_chat')}
                            </span>
                        </Tooltip>
                    </div>
                )
            } */}
        </div>
    );
});

MessageList.displayName = 'MessageList';

export default MessageList;
