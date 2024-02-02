// MessageList.tsx
import React, { useEffect, useRef } from 'react';
import Message from '../message';
import { IChatMessage } from 'chat-list/types/message';
import { cn } from 'chat-list/lib/utils';

interface MessageListProps {
    className?: string;
    messages: IChatMessage[];
    renderMessageContent?: (content: IChatMessage) => React.ReactNode;
}

const MessageList: React.FC<MessageListProps> = ({ className, messages, renderMessageContent }) => {
    const messagesEndRef = useRef<HTMLDivElement>(null);

    const scrollToBottom = () => {
        if (messagesEndRef.current) {
            messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
        }
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages]);
    return (
        <div className={cn('message-list', className)}>
            {messages.map((message, index) => (
                <Message
                    key={index}
                    message={message}
                    timestamp={message.createdAt + ''}
                    renderMessageContent={renderMessageContent}
                />
            ))}
            <div ref={messagesEndRef} />
        </div>
    );
};

export default MessageList;
