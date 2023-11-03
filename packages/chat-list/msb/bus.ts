import { extractMentions, removeMentions, uuid } from '../utils/common'


import { IChatMessage, Sender } from '../types/message'
import { Role } from '../types/chat';
export class MentionedMessage implements IChatMessage {
    content: string;
    type: string | 'text' | 'card';
    from: Sender;
    role: Role;
    mentions: string[];
    constructor(id: string, content: string, type: string, from: Sender, role: Role, mentions: string[] = []) {
        this._id = id;
        this.content = content;
        this.type = type;
        this.from = from;
        this.mentions = mentions;
        this.role = role;
        this.createdAt = new Date().getTime();
        this.hasTime = true;
        this.position = (role == 'assistant' || role == 'system') ? 'left' : 'right';
    }
    _id: string;
    position?: 'pop' | 'left' | 'right' | 'center';
    createdAt?: number;
    hasTime?: boolean;
}

export type MessageCallback = (message: MentionedMessage) => void;

export type SubscribeOption = {
    // subscribe message by metions
    mentions: string[],
    sender: string,
    // subscribe message by role
    role?: Role,
    // type: string[];
}

export type SubscribeItem = {
    callback: MessageCallback,
    option: SubscribeOption
}

class MentionedMessageBus {
    private subscriptions: Record<string, SubscribeItem[]> = {};

    async subscribe(topic: string, callback: MessageCallback, option: SubscribeOption = { mentions: [], sender: '' }): Promise<void> {
        if (!this.subscriptions[topic]) {
            this.subscriptions[topic] = [];
        }
        this.subscriptions[topic].push({ callback, option });
    }

    async publish(topic: string, content = '', type: string, sender: Sender, role: Role): Promise<void> {
        if (!content) {
            return;
        }
        if (!this.subscriptions[topic] || this.subscriptions[topic].length <= 0) {
            return;
        }
        // const tarList = this.subscriptions[topic]
        //     .filter(p => p.option.sender != sender.name);
        // handle mention msessage
        // if (type === 'text') {
        //     const mentions = extractMentions(content);
        //     // const contentWithoutMention = removeMentions(content);
        //     const message = new MentionedMessage(uuid(), content, type, sender, role, mentions);
        //     let result = tarList.find(({ option }) => {
        //         if (option.mentions.length > 0) {
        //             return option.mentions.some(name => mentions.includes(name))
        //         }
        //         return false;
        //     })
        //     debugger;
        //     if (!result) {
        //         result = tarList.find(({ option }) => {
        //             if (option.role) {
        //                 return option.role == role;
        //             }
        //             return false;
        //         })
        //     }
        //     debugger;
        //     if (result) {
        //         return await result.callback(message);
        //     }
        // } else if (type == 'card') {
        //     const message = new MentionedMessage(uuid(), content, type, sender, role, []);
        //     const fun = tarList.find(p => p.option.role === role)
        //         ?.callback;
        //     await fun?.(message);
        // }
        let message: MentionedMessage;
        let mentions: string[] = [];
        if (type === 'text') {
            mentions = extractMentions(content);
            // const contentWithoutMention = removeMentions(content);
            message = new MentionedMessage(uuid(), content, type, sender, role, mentions);
        } else {
            message = new MentionedMessage(uuid(), content, type, sender, role, []);
        }


        for (const { callback, option } of this.subscriptions[topic]) {
            if (option.sender === sender.name) {
                continue;
            }
            if (type === 'text') {
                if (!option) {
                    await callback(message);
                    continue;
                }
                if (option.mentions.length > 0 && mentions.length > 0) {
                    if (option.mentions.some(name => mentions.includes(name))) {
                        await callback(message);
                        continue;
                    }
                }
                if (option.role && option.role === role) {
                    await callback(message);
                    continue;
                }
            } else if (type === 'card') {
                // only user can receive card message
                if (option?.role && option.role === role) {
                    await callback(message);
                    continue;
                }
            }

        }
        // card message,only user can receive
        // if (type == 'card') {
        //     const message = new MentionedMessage(uuid(), content, type, sender, role, []);
        //     const fun = this.subscriptions[topic]
        //         .filter(p => p.option.sender != sender.name)
        //         .find(p => p.option.role === 'user')
        //         ?.callback;
        //     await fun?.(message);
        // }
        // if (type == 'text') {
        //     const mentions = extractMentions(content);
        //     const message = new MentionedMessage(uuid(), content, type, sender, role, mentions);
        //     if (mentions.length == 0) {
        //         const fun = this.subscriptions[topic]
        //             .filter(p => p.option.sender != sender.name)
        //             .find(p => p.option.mentions.length == 0)
        //             ?.callback
        //         await fun?.(message);
        //     } else {
        //         const fun = this.subscriptions[topic]
        //             .filter(p => p.option.sender != sender.name)
        //             .find(p => p.option.mentions.some(name => message.content.includes(`@${name}`)))
        //             ?.callback;
        //         await fun?.(message);
        //     }

        // }

    }

    async unsubscribe(topic: string, callback?: MessageCallback): Promise<void> {
        if (this.subscriptions[topic]) {
            if (callback) {
                this.subscriptions[topic] = this.subscriptions[topic].filter(p => p.callback !== callback)
            } else {
                this.subscriptions[topic] = [];
            }
        }
    }
}

export default new MentionedMessageBus();