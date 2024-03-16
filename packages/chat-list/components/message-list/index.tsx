// MessageList.tsx
import React, { useCallback, useEffect, useRef, useState } from 'react';
import Message from '../message';
import { IChatMessage } from 'chat-list/types/message';
import { cn } from 'chat-list/lib/utils';
import { ChevronsDown, Eraser } from 'lucide-react';
import throttle from 'chat-list/utils/common';
import Tooltip from 'chat-list/components/tooltip';
import { useTranslation } from 'react-i18next';

interface MessageListProps {
    className?: string;
    messages: IChatMessage[];
    onClear?: () => void;
    renderMessageContent?: (content: IChatMessage) => React.ReactNode;
}

function getToBottom(el: HTMLElement) {
    return el.scrollHeight - el.scrollTop - el.offsetHeight;
}

function isNearBottom(el: HTMLElement, n: number) {
    const offsetHeight = Math.max(el.offsetHeight, 600);
    return getToBottom(el) < offsetHeight * n;
}

function isDivNearBottom(targetDiv: HTMLElement) {

    // 判断滚动条是否接近底部（可以根据实际情况调整阈值，比如设为10）
    const threshold = 600;
    return targetDiv.scrollHeight - targetDiv.scrollTop <= targetDiv.clientHeight + threshold;
}


const MessageList: React.FC<MessageListProps> = ({ className, onClear, messages, renderMessageContent }) => {
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const { t } = useTranslation(['base']);
    const wrapper = useRef(null);
    const [showBackBottom, setShowBackBottom] = useState(false);
    const [newCount, setNewCount] = useState(0);
    const newCountRef = useRef(newCount);

    const lastMessage = messages[messages.length - 1];
    const clearBackBottom = () => {
        setNewCount(0);
        setShowBackBottom(false);
    };
    const checkShowBottomRef = useRef(
        throttle((el: HTMLElement) => {
            if (isNearBottom(el, 3)) {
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

    const handleScroll = (e: React.UIEvent<HTMLDivElement, UIEvent>) => {
        checkShowBottomRef.current(e.target);

        // if (onScroll) {
        //   onScroll(e);
        // }
    };
    const scrollToBottom = () => {
        console.log('scrollToBottom')
        if (!messagesEndRef.current) {
            return;
        }
        if (messagesEndRef.current) {
            setTimeout(() => {
                // console.log('scrollIntoView')
                // messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
                // wrapper.current.scrollTop = wrapper.current.scrollHeight;
                if (!wrapper.current) {
                    return;
                }
                wrapper.current.scroll({
                    top: wrapper.current.scrollHeight,
                    behavior: 'smooth'
                });
            }, 100)
        }
    }

    const showNewMessage = () => {
        scrollToBottom();
        setShowBackBottom(false);
    }

    const clearMessages = () => {
        onClear?.();
        setShowBackBottom(false);
    }
    // useEffect(() => {
    //     scrollToBottom();
    // }, [messages]);

    useEffect(() => {
        // if (!wrapper.current) {
        //     return;
        // }
        if (!lastMessage) {
            return;
        }
        if (lastMessage.position === 'right') {
            // console.log('right')
            // 自己发的消息，强制滚动到底部
            scrollToBottom();
            setShowBackBottom(false);
        }
        else if (isNearBottom(wrapper.current, 1)) {
            // console.log('isNearBottom')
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
    return (
        <div className={cn('message-list pb-14', className)} ref={wrapper} onScroll={handleScroll} >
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
                    <div className='float-button z-20' onClick={showNewMessage}>
                        <ChevronsDown height={16} width={16} />
                        <span>
                            {t('base:common.new_messages', {
                                num: newCount
                            })}
                        </span>
                    </div>
                )
            }
            {
                messages.length >= 5 && (
                    <div className='float-button z-10 opacity-50' onClick={clearMessages}>
                        <Tooltip tip="Clean up messages and start new chat">
                            <span className='ml-1'>
                                {t('base:common.new_chat')}
                            </span>
                        </Tooltip>
                    </div>
                )
            }
        </div>
    );
};

export default MessageList;
