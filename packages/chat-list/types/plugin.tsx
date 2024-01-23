import { QuickReplyItemProps } from "@chatui/core";
import { ChatState } from "chat-list/store/chatContext";
import { ChatMessageType, IChatMessage } from "chat-list/types/message";
// import { Role } from "./chat";
import { ReactNode } from "react";
import { extractMentions, removeMentions, sleep, uuid } from "chat-list/utils";
import { GptModel, IMessageBody, LlmModel, Role, ToolFunction } from "./chat";
import CardMute from 'chat-list/components/card-mute'
import React from "react";
import { getAgentModel } from "chat-list/local/local";
import { buildContextChatMessages } from "chat-list/service/chat";
import { getSheetInfo } from "chat-list/service/sheet";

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

export interface ITool {
    name: string;
    description: string;
    parameters: { [x: string]: unknown };
    func: (args: { [x: string]: unknown }) => Promise<string>;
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
     * descrition for command list
     */
    shortDescription: string;
    /**
     * descrition for agent as a tool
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
    tools: ITool[];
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
    onReceive?: (message: IChatMessage) => Promise<IChatMessage | null>;
    /**
     * Excute on Plugin is loaded first
     * @returns 
     */
    onLoad?: () => void;
    shortTermMemory: IMessageBody[];
    memory: IMessageBody[];
    sendTaskSuccessMsg: (result: string, from: IChatMessage['from']) => void;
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
    shortDescription: string;
    description: string;
    instruction = '';
    parameters?: { type: string; properties: any; };
    placeholder?: string;
    introduce: string | (() => ReactNode);
    model?: IModelConfig | (() => Promise<IModelConfig>);
    name: string;
    config: IModelConfig;
    quickReplies: (input: string) => QuickReplyItemProps[];
    onQuickReply: (quickReply: QuickReplyItemProps) => void;
    onSend?: (input: IChatMessage) => void;
    onLoad?: () => void;
    transfer?: (message: IChatMessage) => Promise<IChatMessage>
    shortTermMemory: IMessageBody[] = [];
    memory: IMessageBody[] = [];
    tools: ITool[] = [];
    injectContext: () => Promise<string>;
    buildChatMessage(content: string | React.ReactNode, type: ChatMessageType = 'text', to?: string, role?: Role, alt?: string): IChatMessage {
        // let msgContent = content;

        let text = '', files: File[] = [], card;

        if (type === 'parts') {
            text = (content as any).text;
            files = (content as any).fileList;
        } else if (type === 'text') {
            text = content as string;
        } else if (type === 'file') {
            files = content as File[]
        } else if (type === 'card') {
            card = content as React.ReactNode
        }
        let msgContent = text;
        if (to && type === 'text') {
            msgContent = `@${to}\n${text}`;
        }
        return {
            _id: uuid(),
            type,
            content: alt || msgContent,
            position: role == 'user' ? 'right' : 'left',
            role: role || 'assistant',
            to: to || '',
            mentions: [to] || [],
            card,
            files,
            text,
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
    failedMessage(reason: string, to: IChatMessage['from']) {
        return this.buildChatMessage(`Task executed failed, reason: ${reason}`, 'text', to?.name);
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
            message.mentions = extractMentions(message.content);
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
        const msg = await this.onReceive(message);
        if (msg) {
            this.context.appendMsg(msg);
        }
    }
    /**
     * use this function to send context message and system message to LLM
     * @param instrunction system message, if not set use plugin model config
     * @param tools function call setting
     */
    async chat(input = '', instrunction = '', tools: ToolFunction[] = void 0) {
        const prompt = instrunction || this.instruction;
        // let temperature = 0.7;
        let config;
        if (typeof this.model === 'function') {
            config = await this.model();
        } else {
            config = this.model || { temperature: 0.7 };
        }
        const temperature = typeof config.temperature === 'undefined' ? 0.7 : config.temperature;

        this.memory.push({
            role: 'user',
            content: input
        })
        const context = [{ role: 'system', content: prompt }] as IMessageBody[];
        const messages = context.concat(this.memory);
        const result = await this.context.chat({
            messages,
            temperature,
            tools
        });
        if (result.content) {
            this.memory.push({
                role: 'assistant',
                content: result.content
            })
        }
        return result;
    }
    buildTools = () => {
        if (this.tools.length <= 0) {
            return {
                toolMap: {},
                tools: void 0,
            }
        }
        const toolMap = this.tools.reduce((acc, tool) => {
            if (tool.name) {
                acc[tool.name] = tool.func;
            }
            return acc;
        }, {} as Record<string, any>);

        const tools: ToolFunction[] = this.tools.map(({ name, description, parameters }) => {
            return {
                type: 'function',
                function: {
                    name,
                    description,
                    parameters
                },

            }
        })
        return {
            toolMap,
            tools: tools && tools.length == 0 ? undefined : tools
        }
    }
    summaryHistory = async (memory: IMessageBody[]): Promise<IMessageBody[]> => {
        const summaryPrompt = `You can help me summarize messages, be concise and don't leave out information.`;
        const result = await this.context.chat(
            {
                messages: [{ role: 'system', content: summaryPrompt },
                ...memory,
                { role: 'user', content: 'Please summarize the conversation.' }
                ]
            });
        return [
            {
                role: 'assistant', content: `\n[History]\n${result.content}`
            },
        ];
    }
    onReceive = async (message: IChatMessage) => {
        const { setTyping, chat, plugins, appendMsg } = this.context;
        const { toolMap, tools } = this.buildTools();
        // no plugin ,chat with GPT
        setTyping(true);

        if (this.memory.length > 10) {
            this.memory = await this.summaryHistory(this.memory);
        }

        let loopCount = 5;
        // eslint-disable-next-line no-constant-condition
        const stream = false;
        let instruction = this.instruction;
        let dataContext = this.context.dataContext;
        if (dataContext) {
            instruction = `${this.instruction}\n\n${dataContext}`;
        } else if (this.injectContext) {
            const additionalContext = await this.injectContext();
            instruction = `${this.instruction}\n\n${additionalContext}`;
            dataContext = additionalContext;
        }
        const context: IMessageBody[] = [{
            role: 'system',
            content: instruction,
        }]
        this.memory.push({
            role: 'user',
            content: message.content
        });
        try {
            while (--loopCount > 0) {
                const result = await chat({
                    messages: context.concat(this.memory),
                    temperature: 0.7,
                    tools,
                    stream
                });
                if (typeof result !== 'object') {
                    break;
                }
                if (result.content) {
                    this.memory.push({
                        role: 'assistant',
                        content: result.content
                    })
                    return this.buildChatMessage(result.content, 'text', message.from.name, 'assistant');
                } else {
                    this.memory.push({
                        role: 'assistant',
                        content: result.content,
                        tool_calls: result.tool_calls
                    })
                }
                if (result.tool_calls && result.tool_calls.length > 0) {
                    for (let i = 0; i < result.tool_calls.length; i++) {

                        const tool_cal = result.tool_calls[i];
                        const name = tool_cal.function.name;
                        if (!toolMap[name]) {
                            this.memory.push({
                                "tool_call_id": tool_cal.id,
                                "role": "tool",
                                "name": name,
                                "content": 'Task failed',
                            })
                            continue
                        }
                        try {
                            const args = JSON.parse(tool_cal.function.arguments);

                            const res = await toolMap[name]({
                                ...args,
                                from: {
                                    name: this.action
                                },
                                context: dataContext
                            });

                            if (typeof res === 'string') {
                                // const msg = this.buildChatMessage(res, 'text')
                                // appendMsg(msg);
                                this.memory.push({
                                    "tool_call_id": tool_cal.id,
                                    "role": "tool",
                                    "name": name,
                                    "content": res,
                                })
                            } else if (typeof res == 'object' && typeof res.type === 'string') {
                                // appendMsg(res);
                                this.memory.push({
                                    "tool_call_id": tool_cal.id,
                                    "role": "tool",
                                    "name": name,
                                    "content": res.content
                                })
                            } else {
                                this.memory.push({
                                    "tool_call_id": tool_cal.id,
                                    "role": "tool",
                                    "name": name,
                                    "content": JSON.stringify(res),
                                })
                            }
                        } catch (e) {
                            this.memory.push({
                                "tool_call_id": tool_cal.id,
                                "role": "tool",
                                "name": name,
                                "content": `Task execution failure:${e.message}`,
                            })
                        }


                    }
                }
            }
            if (loopCount <= 0) {
                console.log('loopCount', loopCount)
                return this.buildChatMessage(`Task execution failure.`);
            }

        } catch (e) {

            return this.failedMessage(e.message, message.from);
        }
    }

}

