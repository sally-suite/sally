import { IMessageBody, Role } from "chat-list/types/chat";
import { ChatMessageType, IChatMessage, Sender } from "chat-list/types/message";
import { uuid } from "./common";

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
export const buildChatMessage = (content: string | React.ReactNode | File[], type: ChatMessageType = 'text', role: Role = 'assistant', from?: Sender, mentions: string[] = []): IChatMessage => {
    return {
        _id: uuid(),
        type,
        content,
        card: type === 'card' ? (content as React.ReactNode) : null,
        files: type === 'file' ? (content as File[]) : [],
        position: (role == 'assistant' || role == 'system') ? 'left' : 'right',
        role,
        from,
        mentions
    }

}
let memory: IMessageBody[] = [];
export const shortTermMemory = {
    push(msg: IMessageBody) {
        memory.push(msg)
    },
    list(): IMessageBody[] {
        return memory;
    },
    clear() {
        memory = [];
    },
    length() {
        return memory.length;
    }
}