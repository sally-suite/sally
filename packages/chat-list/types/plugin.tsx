import { QuickReplyItemProps } from "@chatui/core";
import { ChatState } from "chat-list/store/chatContext";
import { ChatMessageType, IChatMessage } from "chat-list/types/message";
// import { Role } from "./chat";
import { ReactNode } from "react";
import { removeMentions, sleep, uuid } from "chat-list/utils";
import { GptModel, IMessageBody, LlmModel, Role, ToolFunction } from "./chat";
import CardMute from 'chat-list/components/card-mute'
import React from "react";
import { getAgentModel } from "chat-list/local/local";
import { buildContextChatMessages } from "chat-list/service/chat";

export interface IModelConfig {
    model?: GptModel;
    temperature?: number;
    prompt?: string;
}

export type DocType = 'sheet' | 'doc' | 'slide';

export type Platform = 'google' | 'office' | 'other';

export interface FileAccept {
    image?: boolean;
    text?: boolean;
    video?: boolean;
    audio?: boolean;
}
export interface IChatPluginRenderProps {
    context: ChatState;
}
export interface IChatPlugin {
    context: ChatState;
    /**
     * suport models value include :'gpt-3.5-turbo' | 'gpt-4' | 'gemini-pro' | 'gemini-pro-vision';
     */
    models?: GptModel[];
    docType?: DocType;
    /**
     * Add-on name, shown in placeholder
     */
    name: string;
    /**
     * Icon of plugin
     */
    icon: string | React.ReactNode | any;
    /**
     * Plugin startup command that uniquely identifies the plugin, starts with /.
     */
    action: string;
    /**
     * instruction of agent
     */
    instruction: string;
    /**
     * Will show in command list
     */
    description: string;
    /**
     * Parameters need to pass to gpt functions
     */
    parameters?: { type: string, properties: any }
    /**
     * Show placeholder in message input box
     */
    placeholder?: string;
    /**
     * When the user enters a command, use this field to reply user
     * to tell user how to use this feature,or show a card
     */
    introduce: string | (() => React.ReactNode);
    model?: IModelConfig | (() => Promise<IModelConfig>);
    quickReplies: (input: string) => QuickReplyItemProps[];
    onQuickReply: (quickReply: QuickReplyItemProps) => void;
    /**
     * Shen get message from GPT, we can use this function to detect it and transfer to 
     * another messsage type
     * @param message 
     * @returns 
     */
    transfer?: (message: IChatMessage) => Promise<IChatMessage>;
    /**
     * From agent part, once sent message to user ,exec this function
     * if gpt sent message, we can use this function get that message
     * @param input 
     * @returns 
     */
    onSend?: (input: IChatMessage) => void;
    /**
     * From agent part, once user sent message, agent will receive message, exec this funcion
     * agent can receive message ,then sent user message
     * if define this function , the response will make in this function, so will not call GPT.
     * if don't define this function, will call GPT to handle user message
     * @param message 
     * @returns 
     */
    onReceive?: (message: IChatMessage) => void;
    /**
     * Excute on Plugin is loaded first
     * @returns 
     */
    onLoad?: () => void;
    shortTermMemory: IMessageBody[];
    sendTaskSuccessMsg: (result: string, from: IChatMessage['from']) => void;
    sendTaskFailedMsg: (reason: string, from: IChatMessage['from']) => void;
    chatWithAgent: (message: IChatMessage) => Promise<void>;
    /**
     * Set file  agent can accept
     */
    fileConfig?: {
        accept?: FileAccept,
        maxSize?: number,
        maxFiles?: number,
        multiple?: boolean,
    };
    render?: () => React.ReactNode;
    [x: string]: any;
}

export abstract class ChatPluginBase implements IChatPlugin {
    context: ChatState;
    // models?: GptModel[] = [LlmModel.GPT3_5_TURBO, LlmModel.GPT4]
    docType?: DocType;
    icon: string | React.ReactElement | any;
    action: string;
    description: string;
    instruction: string;
    parameters?: { type: string; properties: any; };
    placeholder?: string;
    introduce: string | (() => ReactNode);
    model?: IModelConfig | (() => Promise<IModelConfig>);
    name: string;
    config: IModelConfig;
    quickReplies: (input: string) => QuickReplyItemProps[];
    onQuickReply: (quickReply: QuickReplyItemProps) => void;
    onSend?: (input: IChatMessage) => void;
    onReceive?: (message: IChatMessage) => void;
    onLoad?: () => void;
    transfer?: (message: IChatMessage) => Promise<IChatMessage>
    shortTermMemory: IMessageBody[] = [];
    buildChatMessage(content: string | React.ReactNode, type?: ChatMessageType, to?: string, role?: Role, alt?: string): IChatMessage {
        let msgType = type;
        if (!msgType) {
            msgType = typeof content === 'string' ? 'text' : 'card';
        }
        let msgContent = content;
        if (to && msgType === 'text') {
            msgContent = `@${to}\n${content}`;
        }
        return {
            _id: uuid(),
            type: msgType,
            content: alt || msgContent,
            position: role == 'user' ? 'right' : 'left',
            role: role || 'assistant',
            to: to || '',
            mentions: [to] || [],
            card: type === 'card' ? content : undefined,
            from: {
                icon: this.icon,
                avatar: this.icon,
                name: this.action
            }
        }
    }
    async sendMsg(message: IChatMessage) {
        await this.context.sendMsg(message);
    }
    async sendTaskSuccessMsg(result: string, to: IChatMessage['from']) {

        if (!result) {
            await this.sendMsg(this.buildChatMessage(`Task completed.`, 'text', to?.name));
        } else {
            await this.sendMsg(this.buildChatMessage(result, 'text', to?.name));
        }
        this.context.setTyping(false)
    }
    async sendTaskFailedMsg(reason: string, to: IChatMessage['from']) {
        await this.sendMsg(this.buildChatMessage(`Task executed failed, reason: ${reason}`, 'text', to?.name));
    }
    modelConfig: IModelConfig = null;
    async chatWithAgent(message: IChatMessage) {
        if (this.context.mute) {
            this.context.appendMsg(this.buildChatMessage(<CardMute message={message} onContinue={() => {
                this.context.setMute(false);
                this.context.sendMsg(message)
            }} />, 'card'))
            return;
        }
        if (typeof message.content === 'string' && message.content.startsWith('@')) {
            message.content = removeMentions(message.content);
        }

        if (message.content == 'hello' || message.content == 'hi') {
            await sleep();
            this.context.appendMsg(this.buildChatMessage('Hello! How can I assist you today?', 'text'));
            return;
        }

        if (message.content == '你好' || message.content == '你好呀') {
            await sleep();
            this.context.appendMsg(this.buildChatMessage('你好！有什么我可以帮助你的吗？', 'text',));
            return;
        }

        if (this.onReceive) {
            await this.onReceive(message);
            return;
        }

        if (!this.model) {
            this.sendMsg(this.buildChatMessage(`Not set agent model.`, 'text', message.from.name));
            return;
        }

        if (!this.modelConfig) {
            if (typeof this.model === 'function') {
                this.modelConfig = await this.model();
            } else {
                this.modelConfig = this.model;
            }
        }

        if (this.shortTermMemory.length == 0) {
            this.shortTermMemory.push({
                role: 'system',
                content: this.modelConfig.prompt
            })
        }
        this.shortTermMemory.push({
            role: 'user',
            content: message.content
        })
        try {
            const { content } = await this.context.chat({
                messages: this.shortTermMemory,
                temperature: this.modelConfig.temperature
            })
            this.shortTermMemory.push({
                role: 'assistant',
                content: content
            })
            // this.context.appendMsg(this.buildChatMessage(content));
            this.sendTaskSuccessMsg(content, message.from);
            return;
        } catch (e) {
            this.sendTaskFailedMsg(e.message, message.from);
        } finally {
            this.context.setTyping(false);
        }

    }
    /**
     * use this function to send context message and system message to LLM
     * @param instrunction system message, if not set use plugin model config
     * @param tools function call setting
     */
    async chat(instrunction = '', tools: ToolFunction[] = void 0,) {
        let prompt = instrunction;
        let temperature = 0.7;
        if (!instrunction) {
            let config;
            if (typeof this.model === 'function') {
                config = await this.model();
            } else {
                config = this.model;
            }
            prompt = config.prompt;
            temperature = config.temperature;
        }

        const messages = await buildContextChatMessages(this.context.messages, prompt);
        const result = await this.context.chat({
            messages,
            temperature: temperature || 0.7,
            tools
        });
        return result;
    }

}

