// Message.tsx
import { cn } from 'chat-list/lib/utils';
import { IChatMessage } from 'chat-list/types/message';
import Typing from 'chat-list/components/typing'
import React from 'react';

interface MessageProps {
    message: IChatMessage;
    timestamp: string;
    renderMessageContent?: (msg: IChatMessage) => React.ReactNode;
}

const Message: React.FC<MessageProps> = ({ message, timestamp, renderMessageContent }) => {
    if (message.type === 'typing') {
        return (
            <div className={cn([
                "message",
                message.position
            ])}>
                {/* <small className="text-gray-500">{timestamp}</small> */}
                <div className='message-main'>
                    <div className='message-inner'>
                        <Typing />
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className={cn([
            "message",
            message.position
        ])}>
            {/* <small className="text-gray-500">{timestamp}</small> */}
            <div className='message-main'>
                <div className='message-inner'>
                    {renderMessageContent ? renderMessageContent(message) : <p>{message.content}</p>}
                </div>
            </div>
        </div>
    );
};

export default Message;
