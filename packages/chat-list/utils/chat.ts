import { Role } from "chat-list/types/chat";
import { IChatMessage } from "chat-list/types/message";

export const convertMessages = (messages: IChatMessage[]) => {
    return (messages as IChatMessage[])
        .filter((p) => p.type === 'text')
        .map((item) => {
            return {
                role: item.role,
                content: item.content,
            };
        });
};

export const buildChatMessages = (messages: IChatMessage[], role: Role, content: string) => {
    return (messages as IChatMessage[])
        .filter((p) => p.type === 'text')
        .map((item) => {
            return {
                role: item.role,
                content: item.content,
            };
        })
        .concat([
            {
                role,
                content,
            },
        ]);
};
export const buildChatMessage = (content: string | React.ReactNode, type: 'text' | 'card' = 'text', role: Role = 'assistant'): IChatMessage => {
    return {
        _id: Date.now(),
        type,
        content,
        position: (role == 'assistant' || role == 'system') ? 'left' : 'right',
        role
    }

}

