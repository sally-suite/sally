import { ChatMessageType, ChatMessageWithoutId, IChatMessage, IChatOptions, QuickReplyItem, Sender, ToolMessageMeta } from "chat-list/types/message";
import { summarizeToolArgs } from "chat-list/components/tool-message/summary";
import { toolResultToString } from "chat-list/utils/tool-result";
import { ReactNode } from "react";
import { blobToBase64Image, extractToolJsonDataFromMd, getOS, memoize, removeMentions, resizeImg, safeParseToolArguments, sleep, snakeToWords, template, uuid } from "chat-list/utils";
import { GptModel, IChatBody, IChatResult, ICompletionsBody, IMessageBody, Role, ToolFunctinCall, ToolFunction } from "./chat";
import { IChatTree, IChatTreeSnapshot } from "./tree";
import { IUserState } from "./user";
import { IProject } from "./api/user";
import { AGENT_AGENT, getLocalStore } from "chat-list/local/local";
import { isProjectWikiActive } from 'chat-list/project-sources/wiki-enabled';
import i18n from 'chat-list/locales/i18n';
import { IsSupportSystemRoleModel, IsSupportToolCallModel } from "chat-list/config/model";
import taskExecListPrompt from 'chat-list/service/react/task_exec_list.md';
import CustomAgent from 'chat-list/plugins/custom';
import conversationCompressionPrompt from './prompts/conversation_compression_prompt.md'
import siegeTool from "chat-list/tools/siege";
import { skillList } from 'chat-list/skills';
import { MCPRegistry, adaptMCPTools } from 'chat-list/mcp';
import wiki_prompt from './prompts/wiki.md';
import siegeMetaGuidePrompt from './prompts/siege_meta_guide.md';
import mdflowPrompt from './prompts/mdflow.md';

import Ajv from "ajv";
import { getUserMemory } from "chat-list/service/memory";
import { buildMemorySummary } from "chat-list/tools/siege/memory";
import { globalTools } from "chat-list/config/tools";
import ContextChat from "chat-list/components/context-chat";
import React from "react";
import { getPluginConversationId, getSessionMemory, setPluginConversationId, setSessionMemory } from "chat-list/store/chat-core/session-store";
import { isRunCancelled, setRunCancelled } from "chat-list/store/chat-core/run-store";

const ajv = new Ajv();

export interface SiegeTask {
    id: string;
    conversationId: string;
    description: string;
    status: 'pending' | 'running' | 'completed' | 'failed';
    summary?: string;
    createdAt: number;
}

export interface IModelConfig {
    model?: GptModel;
    temperature?: number;
    prompt?: string;
}

export type DocType = 'sheet' | 'doc' | 'slide' | 'chat' | 'side' | 'email' | 'note';

/**
 * Render mode
 * - chat: Chat list
 * - custom: Use render function to custom UI.
 */
export type ModeType = 'chat' | 'custom' | 'mixed' | string;

export type Platform = 'google' | 'office' | 'only' | 'chrome' | 'wps' | 'other';

type DynamicToolMeta = {
    installedAt: number;
    lastUsedAt: number;
};

export interface FileAccept {
    image?: boolean;
    xlsx?: boolean;
    text?: boolean;
    video?: boolean;
    audio?: boolean;
}
export interface IChatPluginRenderProps {
    context: ChatState;
}

export interface DataContextItem {
    /** Context item type: project_folder, sheet_range, selected_text, file, etc. */
    type: string;
    /** Type-specific payload (string or object) */
    data: any;
    /** Model hint explaining how to interpret this context */
    hint?: string;
    /** Optional project content source instance (wiki / zotero plugin install). */
    sourceInstanceId?: string;
}

export type IToolFunction = (args: {
    from?: Sender,
    dataContext?: string,
    context?: ChatState,
    plugin?: any,
    message?: IChatMessage,
    [x: string]: unknown
}) => Promise<string | IChatMessage>;

export interface ITool {
    name: string;
    displayName?: string;
    description: string;
    parameters: { [x: string]: unknown };
    func: IToolFunction;
    tip?: string;
    /** 'native' = local tool (default), 'mcp' = routed through MCPRegistry */
    source?: 'native' | 'mcp';
    /** ID of the MCP server that provides this tool (when source === 'mcp') */
    mcpServerId?: string;
    formatDisplayName?: (args: any) => string;
}

export interface IChatPlugin {
    /**
     * id
     */
    id?: string;
    /**
     * conversation id
     *  */
    conversationId?: string;
    /**
     * chat context
     */
    context: ChatState;
    /**
     * suport models value include :'gpt-3.5-turbo' | 'gpt-4' | 'gemini-pro' | 'gemini-pro-vision';
     */
    models?: GptModel[];
    /**
     * document type
     */
    docType?: DocType;
    /**
     * is custome agent
     */
    isCustom: boolean;
    /**
     * Add-on name, shown in placeholder
     */
    name: string;
    /**
     * render mode chat or custom,default is chat
     */
    mode?: ModeType;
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
    model?: IModelConfig;
    tools: string[];
    agents: string[];
    quickReplies: (input: string) => QuickReplyItem[];
    onQuickReply: (quickReply: QuickReplyItem) => void;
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
    onReceive?: (message: IChatMessage, options?: IChatOptions) => Promise<any>;
    /**
     * Re-attach to a run that is still alive on the server (page reload /
     * returning to a conversation). Resolves true when a live run was found.
     * Only plugins backed by the server agent loop implement this.
     */
    resumeServerRun?: () => Promise<boolean>;
    /**
     * Excute on Plugin is loaded first
     * @returns 
     */
    onLoad?: () => void;
    memory: IMessageBody[];
    sendTaskSuccessMsg: (result: string, from: IChatMessage['from']) => void;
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
    /**
     * Stop chat 
     */
    stop: () => void;
    /**
     * Render message context
     * @returns
     * React.ReactNode
     */
    renderMessageContext?: (context: string, items?: DataContextItem[]) => React.ReactNode;
    [x: string]: any;
}

export abstract class ChatPluginBase implements IChatPlugin {
    constructor(...mixins: any[]) {
        // Apply passed mixins to this instance
        this.applyMixins(this, mixins);
    }
    private applyMixins(derivedCtor: any, baseCtors: any[]) {
        baseCtors.forEach(baseCtor => {
            Object.getOwnPropertyNames(baseCtor).forEach(name => {
                if (name !== 'constructor') {
                    // const descriptor = Object.getOwnPropertyDescriptor(baseCtor, name);
                    // if (descriptor) {
                    //     Object.defineProperty(derivedCtor, name, descriptor);
                    // }
                    derivedCtor[name] = baseCtor[name];
                }
            });
        });
    }
    context: ChatState;
    id?: string;
    // models?: GptModel[] = [LlmModel.GPT3_5_TURBO, LlmModel.GPT4]
    docType?: DocType;
    mode = 'chat';
    isCustom = false;
    icon: string | React.ReactElement | any;
    action: string;
    shortDescription: string;
    description: string;
    instruction = '';
    parameters?: { type: string; properties: any; };
    placeholder?: string;
    introduce: string | (() => ReactNode);
    model: IModelConfig = {
        temperature: 0.7
    };
    name: string;
    config: IModelConfig = {
        temperature: 0.7
    };
    quickReplies = () => [] as QuickReplyItem[];
    onQuickReply: (quickReply: QuickReplyItem) => void;
    onSend?: (input: IChatMessage) => void;
    onLoad?: () => void;
    transfer?: (message: IChatMessage) => Promise<IChatMessage>;
    /** 阶段 6：memory 迁出到 session-store（按会话隔离），保留兼容读写代理 */
    get memory(): IMessageBody[] {
        return getSessionMemory(this.conversationId);
    }
    set memory(memory: IMessageBody[]) {
        setSessionMemory(this.conversationId, memory);
    }
    /** Memory-write hook set by tree system; fires on each push to memory */
    _onMemoryPush: ((msg: IMessageBody) => void) | null = null;

    push = (message: IMessageBody) => {
        this.memory.push(message);
        this._onMemoryPush?.(message);
        if (process.env.NODE_ENV === 'development') {
            console.log(this.action, this.memory);
        }
    };
    tools: string[] = [];
    dynamicTools: string[] = [];
    dynamicToolMeta: Record<string, DynamicToolMeta> = {};
    dynamicSkills: { name: string, instruction: string }[] = [];
    agents: string[] = [];
    injectContext: () => Promise<string>;
    touchDynamicTool(name: string) {
        const now = Date.now();
        const meta = this.dynamicToolMeta[name];
        this.dynamicToolMeta = {
            ...this.dynamicToolMeta,
            [name]: {
                installedAt: meta?.installedAt ?? now,
                lastUsedAt: now,
            }
        };
    }
    removeDynamicToolMeta(name: string) {
        if (!this.dynamicToolMeta[name]) {
            return;
        }
        const nextMeta = { ...this.dynamicToolMeta };
        delete nextMeta[name];
        this.dynamicToolMeta = nextMeta;
    }
    buildToolRegistryInstruction(args: {
        installedToolDescription?: string;
        availableToolDescription?: string;
        skillDescription?: string;
    }) {
        const { installedToolDescription, availableToolDescription, skillDescription } = args;
        const sections: string[] = [];

        if (skillDescription) {
            sections.push(`## Available skills to install:\n${skillDescription}\n\n**IMPORTANT RULES**:\n- To use a skill, call \`siege "skill install <name>"\` to load its instructions.\n- To uninstall a skill, call \`siege "skill uninstall <name>"\`.`);
        }

        if (this.dynamicSkills && this.dynamicSkills.length > 0) {
            sections.push(`## Installed Skills (SOPs):\n${this.dynamicSkills.map(s => `### ${s.name}\n${s.instruction}`).join('\n\n')}`);
        }

        sections.push(`## Tool Registry State:\n- Installed tools: ${installedToolDescription || 'None'}\n- Available tools not installed: ${availableToolDescription || 'None'}\n\n**IMPORTANT RULES**:\n- Only call tools in the installed list directly.\n- For a tool that is not installed, call \`siege "tool install <name>"\` first.\n- Do not uninstall tools unless the user explicitly asks or the system needs to free capacity.\n- The host may auto-uninstall the least recently used tool if the installed tool cap is reached.`);

        return sections.join('\n\n');
    }
    /**
     * Assemble the full system instruction shared by the frontend loop
     * (onReceive / handleByReact) and the server agent loop (sally-chat).
     * Keeps prompt assembly in one place so both paths stay in sync.
     */
    async buildSystemInstruction(args: {
        /** Injected context from plugin.injectContext() (data context). */
        dataContext?: string;
        /** Per-message context (dataContextItems attached by the store) — appended as a <context> block. */
        extraContext?: string;
        installedToolDescription?: string;
        availableToolDescription?: string;
        skillDescription?: string;
        /** Hint for how to read files; defaults to the siege file command. */
        fileHint?: string;
        /**
         * Whether to inject the System Info section (browser OS via getOS()).
         * Default true (frontend-local loops only). The server agent loop must
         * pass false: its shell/file tools execute on the server, and the
         * server injects its own process.platform-based section instead.
         */
        includeSystemInfo?: boolean;
        /**
         * Whether to inject the recent memory-notes summary (buildMemorySummary).
         * Default true (frontend-local loops only). The server agent loop must
         * pass false: the server (agent-loop/loop.ts) injects its own per-user
         * summary — keeping both would duplicate the same section twice.
         */
        includeMemorySummary?: boolean;
    } = {}): Promise<string> {
        const { currentProject } = this.context;
        const {
            dataContext,
            extraContext,
            installedToolDescription,
            availableToolDescription,
            skillDescription,
        } = args;
        let instruction = this.instruction;

        // Inject OS info.
        // Default: browser OS (client-side agent loop only);
        // Server agent loop shell/file tools run on the server;
        // Pass includeSystemInfo: false so server injects real OS via process.platform.
        if (args.includeSystemInfo !== false) {
            const osName = getOS();
            instruction += `\n\n## System Info:\nPlatform: ${osName}\n(When executing CLI commands, use OS-appropriate commands: e.g., 'open' on macOS, 'start' on Windows)`;
        }

        const fileHint = args.fileHint
            ?? `To read project document files, use the siege tool's file command: file <read|map|grep> "<path>" [--lines <N|S-E>] [--tail <N>]`;
        instruction += `\n\n##Project & Document Library\nProject Name: ${currentProject?.name ?? 'Default Project'}\nProject root path: ${currentProject?.path || '(the configured default project directory)'}\n${fileHint}`;

        // Inject wiki prompts when project wiki is enabled
        if (isProjectWikiActive(currentProject)) {
            instruction += wiki_prompt;
        }

        // Tool registry section only applies to the siege-based dynamic tool
        // mechanism; the server loop (no descriptions passed) skips it.
        if (installedToolDescription !== undefined || availableToolDescription !== undefined || skillDescription) {
            instruction += `\n\n${this.buildToolRegistryInstruction({
                installedToolDescription,
                availableToolDescription,
                skillDescription
            })}`;
        }

        if (dataContext) {
            instruction += `\n\n${dataContext}`;
        }

        if (extraContext) {
            instruction += `\n\n(For reference:\n<context>\n${extraContext}\n</context>)`;
        }

        if (i18n.resolvedLanguage) {
            instruction += `\n\n[Language]: \nIf the user does not specify, prioritize responding in ${i18n.resolvedLanguage}.`;
        }

        // Inject user profile
        const profile = await getUserMemory('user_personal_profile');
        if (profile) {
            instruction += `\n\n## User Personal Profile:\n${profile.content}`;
        }

        // Inject recent memory note summaries (title/date/tags; full body on
        // demand). Server agent loop passes false — the server injects its own
        // per-user summary and a client-side one would duplicate it.
        if (args.includeMemorySummary !== false) {
            const memorySummary = await buildMemorySummary(5);
            if (memorySummary) {
                instruction += `\n\n${memorySummary}`;
            }
        }

        // Inject memory behavior guide
        instruction += `\n\n${siegeMetaGuidePrompt}`;

        // Inject MarkdownFlow interactive card guide
        instruction += `\n\n${mdflowPrompt}`;

        return instruction;
    }
    buildChatMessage(content: string | React.ReactNode, type: ChatMessageType = 'text', to?: string, role?: Role, alt?: string): IChatMessage {
        // let msgContent = content;

        let text = '', files: File[] = [], card;

        if (type === 'parts') {
            text = (content as any).text;
            files = (content as any).fileList;
        } else if (type === 'text') {
            text = content as string;
        } else if (type === 'file') {
            files = content as File[];
            text = alt;
        } else if (type === 'card') {
            card = content as React.ReactNode;
            text = alt;
        }
        let msgContent = text;
        if (to && type === 'text') {
            msgContent = `@${to}\n${text}`;
        }
        return {
            _id: uuid(),
            type,
            content: msgContent,
            position: role == 'user' ? 'right' : 'left',
            role: role || 'assistant',
            mentions: to ? [to] : [],
            card,
            files,
            text,
            from: {
                icon: this.icon,
                avatar: this.icon,
                name: this.name
            }
        };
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
        this.context.setTyping(false);
    }
    failedMessage(reason: string, to: IChatMessage['from']) {
        return this.buildChatMessage(`Task executed failed, reason: ${reason}`, 'text', to?.name);
    }
    modelConfig: IModelConfig = null;
    /**
     * use this function to send context message and system message to LLM
     * @param instrunction system message, if not set use plugin model config
     * @param tools function call setting
     */
    async chat(input = '', instrunction = '', tools: ToolFunction[] = void 0) {
        const prompt = instrunction || this.instruction;
        // let temperature = 0.7;
        const config = this.model || { temperature: 0.7 };
        const temperature = typeof config.temperature === 'undefined' ? 0.7 : config.temperature;
        const context = [{ role: 'system', content: prompt }] as IMessageBody[];

        this.push({
            role: 'user',
            content: input
        });
        const result = await this.context.chat({
            messages: context.concat(this.memory),
            temperature,
            tools
        });
        if (result.content) {
            this.push({
                role: 'assistant',
                content: result.content,
                reasoning_content: result.reasoning_content
            });
        }
        return result;
    }
    getTools = () => {
        const { docType, agentTools, plugin } = this.context;

        const tools = this.tools;
        // Skip tools when list is empty
        if (Array.isArray(tools) && tools.length == 0) {
            return [];
        }

        let toolList = [] as IAgentToolItem[];
        const globalToolList = globalTools.map(name => ({ id: name, name: snakeToWords(name), enable: true }));
        if (plugin.action != this.action) {
            toolList = (tools.map((name) => {
                return {
                    id: name,
                    name: snakeToWords(name),
                    enable: true
                };
            }));
        } else if (!agentTools) {
            toolList = (tools.map((name) => {
                return {
                    id: name,
                    name: snakeToWords(name),
                    enable: true
                };
            }));
        } else {
            toolList = agentTools.filter(p => p.enable).map((tool) => {
                return {
                    id: tool.id,
                    name: snakeToWords(tool.name),
                    enable: true
                };
            });
        }
        return toolList.concat(globalToolList);
    };
    getAgents = () => {
        const { docType, plugins } = this.context;
        const colAgentKey = `${docType}_${AGENT_AGENT}_${this.action}`;
        const agents = this.agents || [];
        const colAgents = getLocalStore(colAgentKey);
        if (!colAgents) {
            return (agents.map((name) => {
                const plg = plugins.find(p => p.action == name);
                return {
                    id: plg.action,
                    icon: plg.icon,
                    name: plg.name,
                    enable: true
                };
            }));
        }
        return colAgents;
    };
    buildAgentTools = memoize((colAgents: IAgentToolItem[]) => {
        const { plugins } = this.context;
        const enableAgentsMap: { [x: string]: boolean } = colAgents.filter(p => p.enable).reduce((acc, tool) => {
            return {
                ...acc,
                [tool.id]: true
            };
        }, {});
        const toolList = plugins.filter(p => enableAgentsMap[p.action]);
        const agents: ToolFunction[] = toolList.map((plg) => {
            return {
                type: 'function',
                function: {
                    name: plg.action,
                    description: plg.description,
                    parameters: {
                        "type": "object",
                        "properties": {
                            "content": {
                                "type": "string",
                                "description": 'task description',
                            },
                        },
                        "required": ['content']
                    }
                }
            };
        });
        const agentMap = toolList.reduce((acc, tool) => {
            if (tool.action) {
                acc[tool.action] = tool;
            }
            return acc;
        }, {} as Record<string, any>);
        return {
            agents,
            agentMap,
        };
    });
    buildTools = async (agentTools: IAgentToolItem[]) => {
        const { tools, mcpRegistry, docType } = this.context;
        console.log('[buildTools] agentTools:', agentTools);
        if (agentTools.length <= 0) {
            return { toolMap: {}, tools: void 0, toolDescription: '', skillDescription: '', installedToolDescription: '', availableToolDescription: '' };
        }

        const enableToolMap: { [x: string]: boolean } = agentTools
            .filter(p => p.enable)
            .reduce((acc, tool) => ({ ...acc, [tool.id]: true }), {});

        console.log('[buildTools] tools:', tools);

        const tarTools = tools.filter(p => enableToolMap[p.name]);
        console.log('[buildTools] tarTools:', tarTools);

        let mcpTools: ITool[] = [];
        if (mcpRegistry?.client?.isConnected) {
            try {
                const discovered = await mcpRegistry.discoverTools();
                mcpTools = adaptMCPTools(discovered, mcpRegistry);
            } catch (e) {
                console.warn('[buildTools] MCP tool discovery failed:', e);
            }
        }

        const allTools = [...tarTools, ...mcpTools];
        console.log('[buildTools] allTools:', allTools);
        
        // Ensure allTools itself does not have duplicate names (e.g. from mcpTools overlapping with tarTools)
        const uniqueAllToolsMap = new Map();
        allTools.forEach(t => {
            if (t && t.name) {
                uniqueAllToolsMap.set(t.name, t);
            }
        });
        const deduplicatedAllTools = Array.from(uniqueAllToolsMap.values());

        const toolMap = deduplicatedAllTools.reduce((acc, tool) => {
            if (tool.name) acc[tool.name] = tool;
            return acc;
        }, {} as Record<string, any>);

        const installedDynamicToolSet = new Set(this.dynamicTools);

        // First two tools load eagerly as defaults
        const defaultTools = deduplicatedAllTools.slice(0, 2);
        // Third+ tools are lazy-loaded
        const lazySourceTools = deduplicatedAllTools.slice(2);

        // Default tool ToolFunction list
        const defaultToolList: ToolFunction[] = defaultTools.map(({ name, description, parameters }) => ({
            type: 'function',
            function: { name, description, parameters }
        }));

        // Default tool map (always available)
        const defaultToolMap = defaultTools.reduce((acc, tool) => {
            if (tool.name) acc[tool.name] = tool;
            return acc;
        }, {} as Record<string, any>);

        if (lazySourceTools.length > 0) {
            const dynamicToolMap = this.dynamicTools.reduce((acc, toolName) => {
                const found = toolMap[toolName];
                if (found) acc[toolName] = found;
                return acc;
            }, {} as Record<string, any>);

            const dynamicToolList = this.dynamicTools.map(name => {
                const tool = deduplicatedAllTools.find(p => p.name === name);
                if (!tool) return null;
                return {
                    type: 'function',
                    function: { name: tool.name, description: tool.description, parameters: tool.parameters }
                };
            }).filter(Boolean);

            const installedToolDescription = deduplicatedAllTools
                .filter(tool => defaultToolMap[tool.name] || installedDynamicToolSet.has(tool.name))
                .map(t => `*${t.name}*: ${t.description}`)
                .join('\n');
            const availableToolDescription = deduplicatedAllTools
                .filter(tool => !defaultToolMap[tool.name] && !installedDynamicToolSet.has(tool.name))
                .map(t => `*${t.name}*: ${t.description}`)
                .join('\n');

            const lazyTools = [siegeTool];
            const lazyToolMap = lazyTools.reduce((acc, tool) => {
                if (tool.name) acc[tool.name] = tool;
                return acc;
            }, {} as Record<string, any>);
            const lazyToolList: ToolFunction[] = lazyTools.map(({ name, description, parameters }) => ({
                type: 'function',
                function: { name, description, parameters }
            }));

            // All tool descriptions (for instruction)
            const toolDescription = deduplicatedAllTools.map(t => `*${t.name}*: ${t.description}`).join('\n');
            const skillDescription = (await skillList(docType)).map(t => `*${t.name}*: ${t.description}`).join('\n');

            const finalTools = [...defaultToolList, ...lazyToolList, ...dynamicToolList as any];
            const uniqueToolsMap = new Map();
            finalTools.forEach(t => {
                if (t && t.function && t.function.name) {
                    uniqueToolsMap.set(t.function.name, t);
                }
            });

            return {
                // Default + lazy + dynamically loaded tools
                tools: Array.from(uniqueToolsMap.values()),
                toolMap: {
                    ...defaultToolMap,   // default tools always in map
                    ...dynamicToolMap,   // dynamically loaded tools
                    ...lazyToolMap,      // siege tool
                },
                toolDescription,
                skillDescription,
                installedToolDescription,
                availableToolDescription
            };
        }

        // All tools within first two — load eagerly
        return {
            toolMap,
            tools: defaultToolList.length === 0 ? undefined : defaultToolList,
            toolDescription: defaultToolList.map(t => `*${t.function.name}*: ${t.function.description}`).join('\n'),
            skillDescription: '',
            installedToolDescription: defaultTools.map(t => `*${t.name}*: ${t.description}`).join('\n'),
            availableToolDescription: ''
        };
    };
    buildAllTools = async () => {
        const agentTools: IAgentToolItem[] = this.getTools();

        const { toolMap = {}, tools = [], toolDescription, skillDescription, installedToolDescription, availableToolDescription } = await this.buildTools(agentTools);

        return {
            tools: tools,
            toolMap: {
                ...toolMap,
            },
            toolDescription,
            skillDescription,
            installedToolDescription,
            availableToolDescription
        };
    };
    async handleTools(tool_call: ToolFunctinCall, toolMap: { [x: string]: ITool }, message: any, dataContext: any, runToken?: number) {
        const { appendMsg, model, showMessage, setAgentActivity } = this.context;
        // console.log('tool_call.function.arguments', tool_call.function.arguments)
        // Fallback parse: self-hosted parsers may emit
        // invalid JSON like `undefined( {"command": "..."} )` — try recovery
        const args = safeParseToolArguments(tool_call.function.arguments);
        const name = tool_call.function.name;
        const tool = toolMap[name];
        if (!tool) {
            return `Tool '${name}' is not registered. Call 'siege' tool with command 'tool install ${name}' first.`;
        }
        if (this.dynamicTools.includes(name)) {
            this.touchDynamicTool(name);
        }
        if (tool.parameters) {
            console.log('tool.parameters', tool.parameters)
            const validate = ajv.compile(tool.parameters);
            console.log('tool.args', args)
            const valid = validate(args);
            console.log('tool.valid', valid)
            if (!valid) {
                return `${name} argument validation failed:\n${ajv.errorsText(validate.errors)}\nTry to call the 'siege' tool with command 'tool install ${name}' to refresh the tool schema.`;
            }
        }
        let displayName = tool.displayName || snakeToWords(name, false);
        if (tool.formatDisplayName) {
            displayName = tool.formatDisplayName(args);
        }
        const msg = displayName;

        console.log('this.dynamicTools', this.dynamicTools)

        // Tool card + (optional) process block headline already show the tool name.
        setAgentActivity?.(null);
        const toolMsg = showMessage?.(displayName, 'tool', undefined, {
            name,
            title: displayName,
            args: tool_call.function.arguments,
            summary: summarizeToolArgs(name, args),
        }) as any;
        await sleep(100);
        // Re-check before tool runs (stop/newChat may occur during sleep)
        this.checkAborted(runToken);
        const startedAt = Date.now();
        try {
            const res = await tool?.func({
                ...args,
                from: {
                    name: this.action,
                    icon: this.icon
                },
                message,
                context: this.context,
                plugin: this,
                // Long-running tools: cooperative cancel (rolling adoption)
                abortSignal: this.abortController?.signal
                // dataContext
            });
            if (typeof res == 'object' && res?.type == 'card') {
                appendMsg(res);
                // deleteMsg(msg._id);
            } else {
                toolMsg?.setMeta?.({ result: toolResultToString(res), durationMs: Date.now() - startedAt, status: 'success' });
            }

            return res;
        } catch (e: any) {
            // User abort: propagate; handleToolCall adds interrupted tool message
            if (e?.name === 'AbortError') {
                toolMsg?.failed?.(`${name} tool stopped by user.`);
                throw e;
            }
            console.error(e);
            // Surface the failure as a persistent red row; the message goes back
            // to the model below for self-healing.
            toolMsg?.failed?.(`${name} tool failed: ${e?.message ?? e}`);
            return `${name} tool failed to handle your request:` + e.message;
        }
    }
    handleAgents = async (message: IChatMessage, tool_call: ToolFunctinCall, agentMap: any,) => {
        const { text } = message;
        const { appendMsg } = this.context;

        const name = tool_call.function.name;
        const content = text; //JSON.parse(tool_call.function.arguments)?.content || text;

        const agent: IChatPlugin = agentMap[name];

        appendMsg(this.buildChatMessage(content, 'text', agent.action, 'assistant',));

        let nextMessage = this.buildChatMessage(content, 'text', agent.action, 'assistant',);
        if (message.type == 'parts') {
            nextMessage = this.buildChatMessage({ text: content, fileList: message.files } as any, 'parts', agent.action, 'assistant',);
        }
        const agentReply: any = await agent.onReceive(nextMessage);
        if (agentReply) {
            return agentReply;
        }
        return null;
    };
    /**
     * Remove orphaned tool messages that don't have a matching assistant message with tool_calls
     */
    cleanOrphanedToolMessages = (memory: IMessageBody[]): IMessageBody[] => {
        return memory.reduce<IMessageBody[]>((acc, msg) => {
            if (msg.role === 'tool') {
                // Check if there's a preceding assistant message with matching tool_calls
                const hasMatchingCall = acc.some(
                    m => m.role === 'assistant' &&
                        Array.isArray((m as any).tool_calls) &&
                        (m as any).tool_calls.some((tc: any) => tc.id === (msg as any).tool_call_id)
                );
                if (hasMatchingCall) {
                    acc.push(msg);
                }
                // If no matching call found, drop this orphaned tool message
            } else {
                acc.push(msg);
            }
            return acc;
        }, []);
    };

    summaryHistory = async (memory: IMessageBody[], maxLength = 30): Promise<IMessageBody[]> => {
        const recentCount = 6;
        const maxAllowed = recentCount * 2;

        // Fix: match by tool_call_id to avoid deleting wrong tool results
        const safeCleanedMemory = this.cleanOrphanedToolMessages(memory);

        if (safeCleanedMemory.length <= maxLength) {
            return safeCleanedMemory;
        }

        const memoryTextOnly = safeCleanedMemory.map(p => {
            if (Array.isArray(p.content)) {
                return {
                    ...p,
                    content: p.content.map(c => c.text).join('\n')
                };
            }
            return p;
        });

        const content = template(conversationCompressionPrompt, {
            input: JSON.stringify(memoryTextOnly, null, 2)
        }) + '\n\n**IMPORTANT**: If there are any important user facts/preferences, update them using `update_user_profile`. If there are repeatable workflows, save them as permanent skills using `save_as_skill`.';

        const result = await this.context.chat({
            messages: [{ role: 'user', content: content }]
        });

        const contexts = this.context.messages.filter(p => p.context);

        const hardLimit = Math.max(0, safeCleanedMemory.length - maxAllowed);
        let sliceIndex = Math.max(0, safeCleanedMemory.length - recentCount);

        while (sliceIndex > hardLimit) {
            const msg = safeCleanedMemory[sliceIndex];
            if (
                msg.role === 'tool' ||
                (msg.role === 'assistant' && Array.isArray((msg as any).tool_calls) && (msg as any).tool_calls.length > 0)
            ) {
                sliceIndex--;
            } else {
                break;
            }
        }

        // Hard fallback
        sliceIndex = Math.max(sliceIndex, hardLimit);

        const rawLastMessages = safeCleanedMemory.slice(sliceIndex);

        // Fix: skip orphan tool messages at start after truncation
        let startIndex = 0;
        while (startIndex < rawLastMessages.length && rawLastMessages[startIndex].role === 'tool') {
            startIndex++;
        }

        const lastMessages = rawLastMessages.slice(startIndex);

        const summaryContent = contexts.length > 0
            ? `[Context]\n${contexts[contexts.length - 1].context}\n\n[History]\n${result.content}`
            : `\n[History]\n${result.content}`;

        // After compression, messages must include a user message:
        // Some servers require "No user query found" / "first message must be user",
        // Original user turns may be summarized away; truncated tail may be assistant/tool only.
        // Summary message uses user role (history digest as supplemental user context).
        const summaryMessages: IMessageBody[] = [
            { role: 'user', content: summaryContent },
            ...lastMessages,
        ];

        // Fallback 1: first non-tool message must be user
        let startIndex2 = 0;
        while (startIndex2 < summaryMessages.length && summaryMessages[startIndex2].role !== 'user') {
            startIndex2++;
        }
        const safeMessages = summaryMessages.slice(startIndex2);

        // Fallback 2: if empty after truncation, keep summary only
        if (safeMessages.length === 0) {
            return [{ role: 'user', content: summaryContent }];
        }
        return safeMessages;
    };
    handleToolCall = async (message: IChatMessage, response: IChatResult, toolMap: { [x: string]: ITool }, dataContext: string, runToken?: number) => {
        const { tool_calls } = response;
        let currentToolMap = { ...toolMap };
        // Ensure non-empty tool_call ids
        tool_calls.forEach(tool_call => {
            if (!tool_call.id) {
                tool_call.id = Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
            }
            if (!tool_call.type) {
                tool_call.type = 'function';
            }
        });
        if (response.reasoning_content) {
            this.push({
                role: 'assistant',
                content: response.content,
                tool_calls: tool_calls,
                reasoning_content: response.reasoning_content
            });
        } else {
            this.push({
                role: 'assistant',
                content: response.content,
                tool_calls: tool_calls
            });
        }

        for (let i = 0; i < tool_calls.length; i++) {
            const tool_call = tool_calls[i];
            const name = tool_call.function.name;
            try {
                // Check abort before each tool (stop/newChat)
                this.checkAborted(runToken);
                let res;
                if (typeof currentToolMap[name] !== 'undefined') {
                    res = await this.handleTools(tool_call, currentToolMap, message, dataContext, runToken);
                }
                if (!res) {
                    this.push({
                        "tool_call_id": tool_call.id,
                        "role": "tool",
                        "name": name,
                        "content": `${name} tool failed to handle your request`
                    });
                    continue;
                }
                if (typeof res === 'string') {
                    this.push({
                        "tool_call_id": tool_call.id,
                        "role": "tool",
                        "name": name,
                        "content": res,
                    });
                } else if (typeof res == 'object' && typeof res.content === 'string') {
                    this.push({
                        "tool_call_id": tool_call.id,
                        "role": "tool",
                        "name": name,
                        "content": res.content
                    });
                } else {
                    this.push({
                        "tool_call_id": tool_call.id,
                        "role": "tool",
                        "name": name,
                        "content": JSON.stringify(res),
                    });
                }

                // siege can install/uninstall tools; refresh tool map immediately
                // so subsequent tool_calls in the same assistant turn can use new tools.
                if (name === 'siege') {
                    const { toolMap: refreshedToolMap = {} } = await this.buildAllTools();
                    currentToolMap = { ...refreshedToolMap };
                }

            } catch (e: any) {
                if (e?.name === 'AbortError') {
                    // User abort: add interrupted tool message for valid memory, then exit loop
                    this.push({
                        tool_call_id: tool_call.id,
                        role: 'tool',
                        name,
                        content: 'The task was stopped by the user before this tool finished.',
                    });
                    throw e;
                }
                console.error(e);
                this.push({
                    "tool_call_id": tool_call.id,
                    "role": "tool",
                    "name": name,
                    "content": 'Task execution failure:' + e.message,
                });
            }

        }
    };
    handleAgentCall = async (message: IChatMessage, response: IChatResult, toolMap: any): Promise<any> => {
        const { tool_calls } = response;
        // this.push({ role: 'assistant', content: response.content, tool_calls: tool_calls })
        for (let i = 0; i < tool_calls.length; i++) {
            const tool_call = tool_calls[i];
            const name = tool_call.function.name;
            try {
                let res;
                if (typeof toolMap[name] === 'object') {
                    res = await this.handleAgents(message, tool_call, toolMap);
                }
                if (!res) {
                    return;
                }
                if (typeof res === 'string') {
                    this.push({
                        "role": 'assistant',
                        "content": res,
                    });
                } else if (typeof res == 'object' && typeof res.type === 'string') {
                    this.push({
                        "role": 'assistant',
                        "content": res.content
                    });
                } else {
                    this.push({
                        "role": 'assistant',
                        "content": JSON.stringify(res),
                    });
                }

            } catch (e) {
                this.push({
                    "role": 'assistant',
                    "content": 'Task execution failure',
                });
            }

        }
    };
    // convertMessageToMark = async (message: IChatMessage): Promise<IChatMessage> => {
    //     if (message.type == 'text') {
    //         return message;
    //     }
    //     if (message.type === 'file') {

    //     }
    //     if (message.type === 'image') {

    //     }
    //     if (message.type === 'parts') {

    //     }
    // }
    /** 阶段 6：会话 id 迁出到 session-store（按插件 action 隔离），保留兼容读写代理 */
    get conversationId(): string {
        return getPluginConversationId(this.action);
    }
    set conversationId(id: string) {
        setPluginConversationId(this.action, id);
    }
    /** Clear pending typing timer on stop */
    _typingTimer: NodeJS.Timeout | null = null;
    abort: () => void = null;
    /** Active AbortController (new per startRun, aborted on stop) */
    abortController: AbortController | null = null;
    /** Run token: incremented each startRun to detect stale runs */
    runToken = 0;
    /** 阶段 6：停止标记迁出到 run-store 的 cancelled，保留兼容读写代理 */
    get stopped(): boolean {
        return isRunCancelled(this.conversationId);
    }
    set stopped(value: boolean) {
        setRunCancelled(this.conversationId, value);
    }

    /**
     * Start a new agent run: bump runToken, reset stop flag,
     * abort stale AbortController and create a new one.
     * Returns run token for checkAborted.
     */
    startRun = (): number => {
        this.runToken++;
        this.stopped = false;
        try {
            this.abortController?.abort();
        } catch (e) {
            // ignore
        }
        this.abortController = new AbortController();
        return this.runToken;
    };

    /** Whether this run is still valid (not stopped, token fresh, signal not aborted) */
    isRunActive = (token?: number): boolean => {
        if (this.stopped) return false;
        if (typeof token === 'number' && token !== this.runToken) return false;
        if (this.abortController?.signal.aborted) return false;
        return true;
    };

    /**
     * Throws AbortError when run was stopped; caught by outer handler.
     * @param token optional run token from startRun
     */
    checkAborted = (token?: number) => {
        if (!this.isRunActive(token)) {
            const e: any = new Error('Aborted');
            e.name = 'AbortError';
            throw e;
        }
    };

    stop = () => {
        if (window.abort) {
            window.abort();
        }
        if (this.abort) {
            this.abort();
        }
        // Task-level abort: stop agent loop during tool execution
        this.stopped = true;
        try {
            this.abortController?.abort();
        } catch (e) {
            // ignore
        }
        // Clear pending typing timer so stop does not later flip to typing
        if (this._typingTimer) {
            clearTimeout(this._typingTimer);
            this._typingTimer = null;
        }
        if (this.context?.setTyping) {
            this.context.setTyping(false);
        }
        this.context?.setAgentActivity?.(null);
        if (this.context?.setStatus) {
            this.context.setStatus('done');
        }
    };
    renderMessageContext = (context: string, items?: DataContextItem[]) => {
        return (
            <ContextChat content={context} items={items} />
        );
    };
    // handleCall = async (message: IChatMessage, result: IChatResult, toolMap: any, dataContext: string) => {
    //     const toolCalls = result.tool_calls.filter(p => this.tools.includes(p.function.name));
    //     if (toolCalls && toolCalls.length > 0) {
    //         await this.handleToolCall(message, result, toolMap, dataContext);
    //     }
    //     const agentCalls = result.tool_calls.filter(p => this.agents.includes(p.function.name));
    //     if (agentCalls && agentCalls.length > 0) {
    //         return await this.handleAgentCall(message, result, toolMap, dataContext);
    //     }
    // }
    prependContext = (message: IChatMessage): IMessageBody => {
        const content = message.content;
        // Append timestamp
        const datetime = new Date().toLocaleString();
        // Resolve timezone
        const timeZoneName = new Intl.DateTimeFormat().resolvedOptions().timeZone;
        const timestamp = `(For reference only: system time = ${datetime}, ${timeZoneName})`
        const context = message.context ? `(For reference:\n<context>\n\n${message.context})\n\n</context>` : '';
        return {
            role: 'user',
            content: content + (context ? `\n\n${context}` : '') + '\n\n' + timestamp
        };
    }
    convertMessage = async (message: IChatMessage): Promise<IMessageBody> => {
        const { files } = message;
        const ps = files.filter(p => p.type.startsWith('image')).map(async (file) => {
            const base64 = await blobToBase64Image(file);
            const url = await resizeImg(base64, 1024, 1024);
            // console.log(url)
            return {
                type: 'image_url',
                image_url: {
                    url
                }
            };
        });

        const images = await Promise.all(ps);
        const content = message.context ? message.context + '\n\n' + message.content : message.content;
        // Append timestamp
        const datetime = new Date().toLocaleString();
        // Resolve timezone
        const timeZoneName = new Intl.DateTimeFormat().resolvedOptions().timeZone;
        const timestamp = `(For reference only: system time = ${datetime}, ${timeZoneName})`
        const msgs: any = [{ type: 'text', text: content + '\n\n' + timestamp }, ...images];
        return {
            role: 'user',
            content: msgs
        };
    };
    prepareMessage = async (message: IChatMessage): Promise<IMessageBody> => {
        if (message.type === 'parts') {
            return await this.convertMessage(message);
        }
        return this.prependContext(message);
    }
    removeMessageKey = (list: IMessageBody[]) => {
        return list.map(p => {
            const { key, ...rest } = p;
            return rest;
        })
    }
    async onReceive(message: IChatMessage, options: IChatOptions = { stream: true, maxMemoryLength: 30 }) {

        const { setTyping, setStatus, platform, model, plugin, plugins, user, chat, appendMsg, updateMsg, provider, showMessage, currentProject } = this.context;
        setTyping(true);
        setStatus('typing');

        // if (message.mentions && message.mentions.length > 0) {
        //     // let other agent do this work
        //     const mentions = message.mentions;
        //     let allMsg = '';
        //     let foundAgents = false;

        //     for (let i = 0; i < mentions.length; i++) {
        //         const agentName = mentions[i];
        //         if (agentName === plugin.action) {
        //             continue;
        //         }
        //         const agent = plugins.find(p => p.action.toLowerCase() === agentName.toLowerCase());
        //         if (!agent) {
        //             continue;
        //         }
        //         foundAgents = true;

        //         const msg = await agent.onReceive({
        //             ...message,
        //             mentions: []
        //         });
        //         if (!msg) {
        //             continue;
        //         }
        //         const replyContent = removeMentions(msg.content);
        //         allMsg += replyContent + '\n';
        //         // Display the agent's response in the chat UI
        //         appendMsg(this.buildChatMessage(replyContent, 'text', '', 'assistant'));
        //     }

        //     if (allMsg) {
        //         this.push({
        //             role: 'user',
        //             content: message.context ? message.context + '\n\n' + message.content : message.content
        //         });
        //         this.push({
        //             role: 'assistant',
        //             content: allMsg
        //         });
        //         return;
        //     }

        //     if (foundAgents) {
        //         // Found matching agent(s) but no response returned, still record in memory
        //         this.push({
        //             role: 'user',
        //             content: message.context ? message.context + '\n\n' + message.content : message.content
        //         });
        //         return;
        //     }

        //     // No matching agents found, fall through to normal processing
        //     message.mentions = [];
        // }
        // if (message.mentions && message.mentions.length == 0) {
        //     if (message.type == 'parts') {
        //         if (message.files.some(p => p.name.includes('png') || p.name.includes('jpg') || p.name.includes('jpeg'))) {
        //             if (this.action !== 'vision') {
        //                 const agent = plugins.find(p => p.action === 'vision');
        //                 if (agent) {
        //                     this.push({
        //                         role: 'user',
        //                         content: message.context ? message.context + '\n\n' + message.content : message.content
        //                     });
        //                     appendMsg(this.buildChatMessage(`@Vision ${message.content}`, 'text', '', 'assistant'));
        //                     const msg = await agent.onReceive(message);
        //                     if (msg && msg.content) {
        //                         this.push({
        //                             role: 'assistant',
        //                             content: msg.content
        //                         });
        //                     }
        //                     return msg;
        //                 }
        //             }
        //         }
        //          else if (message.files.some(p => p.name.includes('xls') || p.name.includes('xlsx'))) {
        //             if (this.action !== 'python') {
        //                 const agent = plugins.find(p => p.action === 'python');
        //                 if (agent) {
        //                     const userMsg = await this.prepareMessage(message);
        //                     this.push(userMsg);
        //                     appendMsg(this.buildChatMessage(`@Python ${message.content}`, 'text', '', 'assistant'));
        //                     const msg = await agent.onReceive(message);
        //                     if (msg && msg.content) {
        //                         this.push({
        //                             role: 'assistant',
        //                             content: msg.content
        //                         });
        //                     }
        //                     return msg;
        //                 }
        //             }
        //         }
        //     }
        // }
        // const { tools, toolMap, toolDescription } = this.buildAllTools();

        const tarModel = options.model || model;
        if (!IsSupportToolCallModel(tarModel, provider) && this.tools.length > 0) {
            // if (tarModel.toLowerCase().indexOf('deepseek') >= 0) {
            //     return await this.handleByReactForDeepseek(message, options);
            // }
            return await this.handleByReact(message, options);
        }

        let dataContext = '';
        if (this.injectContext) {
            const additionalContext = await this.injectContext();
            // instruction += `\n\n${additionalContext}`;
            dataContext = additionalContext;
        }

        // if (i18n.resolvedLanguage) {
        //     instruction += `\n\n[Language]: \nIf the user does not specify, prioritize responding in ${i18n.resolvedLanguage}.`
        // }

        // const context: IMessageBody[] = []
        // if (IsSupportSystemRoleModel(tarModel)) {
        //     context.push({
        //         role: 'system',
        //         content: instruction
        //     })
        // }

        if (this.memory.length > (options.maxMemoryLength || 30)) {
            this.memory = await this.summaryHistory(this.memory, options.maxMemoryLength || 30);
        }
        const userMsg = await this.prepareMessage(message);
        this.push({
            key: message._id,
            ...userMsg
        });

        // Start new run: abort stale work, capture run token
        const runToken = this.startRun();

        // const msgs: any = this.buildContextMessage(message.content);
        let resMsg = this.buildChatMessage('', 'text');
        let isAppend = false;
        let autoResetCount = 0;
        const maxLoopCount = 20;
        let loopCount = maxLoopCount;
        let isStream = false;
        // if api dos not support stream,use this var to know if it is stream
        try {
            while (true) {
                if (--loopCount <= 0) {
                    const lastMsg = this.memory[this.memory.length - 1];
                    const isStillRunning =
                        lastMsg?.role === 'tool' ||
                        (lastMsg?.role === 'assistant' &&
                            Array.isArray((lastMsg as any).tool_calls) &&
                            (lastMsg as any).tool_calls.length > 0);

                    if (isStillRunning && autoResetCount < 3) {
                        autoResetCount++;
                        loopCount = maxLoopCount;
                        setTyping(true);
                        setStatus('typing');
                        this.memory = await this.summaryHistory(
                            this.memory,
                            options.maxMemoryLength || 30
                        );
                        console.log(
                            `[onReceive] Auto reset loopCount, attempt ${autoResetCount}/3`
                        );
                    } else {
                        break;
                    }
                }

                if (this.context.mute) {
                    break;
                }

                // Check abort before each LLM request (stop/newChat)
                this.checkAborted(runToken);

                // ------------------ Moved inside ------------------
                const { tools, toolMap, installedToolDescription, availableToolDescription, skillDescription } = await this.buildAllTools();
                const instruction = await this.buildSystemInstruction({
                    dataContext,
                    installedToolDescription,
                    availableToolDescription,
                    skillDescription
                });
                // ------------------ Moved inside ------------------

                const context: IMessageBody[] = []
                if (IsSupportSystemRoleModel(tarModel)) {
                    context.push({
                        role: 'system',
                        content: instruction
                    })
                }
                // ------------------ Moved inside ------------------

                setTyping(true);
                setStatus('typing');
                // Clean orphaned tool messages before sending to API to prevent 400 errors
                this.memory = this.cleanOrphanedToolMessages(this.memory);
                const messages = this.removeMessageKey(context.concat(this.memory));
                const stream: boolean = options.stream;
                const tarTools = options.tools || tools;
                // const tarModel = options.model || model;
                let thinkingMsg: any;
                const startTypingTimer = () => {
                    if (this._typingTimer) return;
                    this._typingTimer = setTimeout(() => {
                        // status stays 'processing', user sees typing indicator
                        setTyping(true);
                        this._typingTimer = null;
                    }, 800);
                };
                const clearTypingTimer = () => {
                    if (this._typingTimer) {
                        clearTimeout(this._typingTimer);
                        this._typingTimer = null;
                    }
                };
                const result = await chat({
                    agent: this.action,
                    messages,
                    model: tarModel,
                    // functions,
                    tools: tarTools,
                    stream: stream
                }, async (done: boolean, res: IChatResult, abort) => {
                    this.abort = abort;
                    isStream = true;

                    if (!res || (!res.content && !res.reasoning_content && (!res.images || res.images.length == 0))) {
                        return;
                    }

                    if (res.reasoning_content) {
                        // Reset timer: reasoning content is arriving
                        clearTypingTimer();
                        if (!res.content && !res.images && (!res.tool_calls || res.tool_calls.length === 0)) {
                            if (!thinkingMsg) {
                                thinkingMsg = showMessage('', 'thinking');
                            }
                            thinkingMsg.update(res.reasoning_content)
                        } else {
                            if (thinkingMsg) {
                                thinkingMsg.succeeded(res.reasoning_content)
                            }
                        }
                    }

                    // const content = res.reasoning_content ? `${res.reasoning_content}\n\n----\n\n${res.content}` : res.content;
                    const content = res.content || "";

                    // Reset timer: content is arriving
                    if (content.trim() || (res.images && res.images.length > 0)) {
                        clearTypingTimer();
                    }

                    if (!done && (content.trim() || (res.images && res.images.length > 0))) {
                        if (!isAppend) {
                            setStatus('processing');
                            resMsg.content = content
                            appendMsg(resMsg);
                            isAppend = true;
                        } else {
                            resMsg.content = content
                            updateMsg(resMsg._id, resMsg);
                        }
                    }

                    if (res.tool_calls && res.tool_calls.length > 0) {
                        clearTypingTimer();
                        setTyping(true);
                        setStatus('typing');
                    }

                    if (done) {
                        clearTypingTimer();
                        setStatus('done');
                        if (content) {
                            resMsg.content = content;
                            if (!isAppend) {
                                appendMsg(resMsg);
                                isAppend = true;
                            } else {
                                updateMsg(resMsg._id, resMsg);
                            }
                        }
                        if (res?.images?.length > 0) {
                            const imgStr = res.images.map((img: any) => {
                                return `![image](${img?.image_url?.url})`
                            }).join('\n');
                            resMsg.content = content ? content + '\n\n' + imgStr : imgStr;
                            // Image-only: images may arrive in done before message exists —
                            // append first for _id, then update; else updateMsg(undefined) skips image
                            if (!isAppend) {
                                appendMsg(resMsg);
                                isAppend = true;
                            } else {
                                updateMsg(resMsg._id, resMsg);
                            }
                        }
                        isAppend = false;
                        resMsg = this.buildChatMessage('', 'text');
                        return;
                    }

                    // Start timer: if no content/reasoning for 800ms, show typing indicator
                    // (covers tool_call delay, network lag, etc.)
                    if (!this._typingTimer && !(res.tool_calls && res.tool_calls.length > 0)) {
                        startTypingTimer();
                    }

                });
                clearTypingTimer();
                setStatus('processing');
                if (!result) {
                    break;
                } else if (typeof result === 'string') {
                    if ((result as string).startsWith("{")) {
                        this.push({ role: 'assistant', content: result });
                        return this.buildChatMessage(result);
                    }
                    break;
                }
                if (result.content && (result.tool_calls && result.tool_calls.length > 0)) {
                    setTyping(true);
                    // this.push({ role: 'assistant', content: result.content })
                    if (!isStream) {
                        // this.push({ role: 'assistant', content: result.content })
                        appendMsg(this.buildChatMessage(result.content));
                    }
                    const invalidCalls = result.tool_calls.filter(p => !toolMap[p.function.name]);
                    if (invalidCalls.length > 0) {
                        const invalidNames = invalidCalls.map(p => p.function.name).join(', ');
                        this.push({
                            role: 'user',
                            content: `You can't use tool ${invalidNames} before you get schema of it, you must use the 'siege' tool with command 'tool install <tool_name>' to load the schema first.`
                        });
                    }
                    const toolCalls = result.tool_calls.filter(p => toolMap[p.function.name]);
                    if (toolCalls && toolCalls.length > 0) {
                        await this.handleToolCall(message, { ...result, tool_calls: toolCalls }, toolMap, dataContext, runToken);
                    }
                    // const agentCalls = result.tool_calls.filter(p => this.agents.includes(p.function.name));
                    // if (agentCalls && agentCalls.length > 0) {
                    //     return await this.handleAgentCall(message, { ...result, tool_calls: agentCalls }, toolMap);
                    // }
                } else if (result.content || result.images?.length > 0) {

                    if (result.images?.length > 0) {
                        this.push({ role: 'assistant', content: result.content, images: result.images });
                    } else {
                        if (result.reasoning_content) {
                            this.push({
                                role: 'assistant',
                                content: result.content || "",
                                reasoning_content: result.reasoning_content
                            });
                        } else {
                            this.push({ role: 'assistant', content: result.content });
                        }

                    }

                    if (!isStream) {
                        // this.push({ role: 'assistant', content: result.content });
                        if (result.content || result.images?.length > 0) {
                            const content = result.content;
                            const msg = this.buildChatMessage(content);
                            if (result.images?.length > 0) {
                                const imgStr = result.images.map((img: any) => {
                                    return `![image](${img?.image_url?.url})`
                                }).join('\n');

                                msg.content = content ? content + '\n\n' + imgStr : imgStr;
                            }
                            appendMsg(msg);
                        }
                        return;
                    } else {
                        return this.buildChatMessage(result.content);
                    }
                } else if (result.tool_calls && result.tool_calls.length > 0) {
                    const invalidCalls = result.tool_calls.filter(p => !toolMap[p.function.name]);
                    if (invalidCalls.length > 0) {
                        const invalidNames = invalidCalls.map(p => p.function.name).join(', ');
                        this.push({
                            role: 'user',
                            content: `You can't use tool ${invalidNames} before you get schema of it, you must use the 'siege' tool with command 'tool install <tool_name>' to load the schema first.`
                        });
                    }
                    const toolCalls = result.tool_calls.filter(p => toolMap[p.function.name]);
                    if (toolCalls && toolCalls.length > 0) {
                        await this.handleToolCall(message, { ...result, tool_calls: toolCalls }, toolMap, dataContext, runToken);
                    }
                    // const agentCalls = result.tool_calls.filter(p => this.agents.includes(p.function.name));
                    // if (agentCalls && agentCalls.length > 0) {
                    //     return await this.handleAgentCall(message, { ...result, tool_calls: agentCalls }, toolMap);
                    // }
                } else if (result.reasoning_content) {
                    // Thinking truncated (max_tokens) with no final content/tool_calls
                    this.push({
                        role: 'assistant',
                        content: result.content || '',
                        reasoning_content: result.reasoning_content
                    });
                    // Auto-continue on length to avoid duplicate user "continue" messages
                    if (result.finish_reason === 'length') {
                        continue;
                    }
                    break;
                } else {
                    console.warn('[onReceive] Unhandled result branch:', JSON.stringify(result, null, 2));
                    break;
                }

            }
        } catch (error) {
            if (error.name === 'AbortError') {
                console.log('Fetch aborted:')
                return;
            }
            throw error;
        } finally {
            setTyping(false);
            setStatus('done');
        }
    }

    async callTool(message: IChatMessage, toolName: string, callback: (content: string) => void, options = { stream: true }) {
        const { model, chat, user, platform } = this.context;
        // Start new run (supports stop/newChat)
        const runToken = this.startRun();

        let instruction = this.instruction;
        const dataContextItems = this.context.dataContextItems;
        if (dataContextItems && dataContextItems.length > 0) {
            const contextStr = dataContextItems.map(item => {
                const hint = item.hint ? `Hint: ${item.hint}\n` : '';
                const dataStr = typeof item.data === 'string' ? item.data : JSON.stringify(item.data, null, 2);
                return `[Context Type: ${item.type}]\n${hint}${dataStr}`;
            }).join('\n\n---\n\n');
            instruction = `${this.instruction}\n\n${contextStr}`;
        } else if (this.injectContext) {
            const additionalContext = await this.injectContext();
            instruction = `${this.instruction}\n\n${additionalContext}`;
        }

        const context: IMessageBody[] = [{
            role: 'system',
            content: instruction
        }];

        // const msgs: any = this.buildContextMessage(message.content);
        const { tools, toolMap } = await this.buildAllTools();
        let isAppend = false;
        const stream = options.stream;
        let isStream = false;
        const result = await chat({
            agent: this.action,
            messages: context.concat([{
                role: 'user',
                content: message.content
            }]),
            temperature: 0.7,
            // functions,
            tools: tools.filter(p => p.function.name == toolName),
            stream
        }, async (done: boolean, res: IChatResult, abort) => {
            this.abort = abort;
            isStream = true;
            if (!res.content) {
                return;
            }
            if (res.content) {
                if (!isAppend) {
                    callback?.(res.content);
                    isAppend = true;
                } else {
                    callback?.(res.content);
                }
            }
            if (done) {
                if (res.content) {
                    callback?.(res.content);
                }
                isAppend = false;
            }
        });
        if (!result) {
            return;
        } else if (typeof result === 'string') {
            if ((result as string).startsWith("{")) {
                return this.buildChatMessage(result);
            }
            return;
        }

        if (result.content) {
            callback?.(result.content);
        }

        if (result.tool_calls && result.tool_calls.length > 0) {
            const toolCalls = result.tool_calls;
            const tool_call = toolCalls[0];
            const name = tool_call.function.name;
            try {
                this.checkAborted(runToken);
                let res;
                if (typeof toolMap[name] === 'function') {
                    // res = await this.handleTools(tool_call, toolMap, message, dataContext)
                    let args = safeParseToolArguments(tool_call.function.arguments);
                    res = await toolMap[name]({
                        ...args,
                        from: {
                            name: this.action,
                            icon: this.icon
                        },
                        message,
                        context: this.context,
                        abortSignal: this.abortController?.signal
                    });
                }
                if (!res) {
                    return `${name} tool failed to handle your request`;
                }
                if (typeof res === 'string') {
                    return res;
                } else if (typeof res == 'object' && typeof res.content === 'string') {
                    return res.content;
                } else {
                    return JSON.stringify(res);
                }
            } catch (e) {
                return e.message;
            }
        }
    }
    async fixJsonFormat(jsonData: string) {
        const { chat } = this.context;
        const prompt = `Extract json and Fix json,markdown or LaTeX format error,only return json,don't wrap it in \`\`\`.":\n\n${jsonData}`;
        const messages: any[] = [{
            role: 'user',
            content: prompt
        }];
        const result = await chat(
            { messages, temperature: 0.5, stream: true },
            async (done: boolean, res: IChatResult, abort) => {
                this.abort = abort;
            }
        );
        return result.content;
    }
    async handleByReact(message: IChatMessage, options: IChatOptions = { stream: true, maxMemoryLength: 30 }) {
        const { setTyping, setStatus, setAgentActivity, platform, showMessage, model, plugin, plugins, user, chat, appendMsg, updateMsg, currentProject } = this.context;
        setTyping(true);
        setStatus('typing');
        setAgentActivity?.(i18n.t('chat.agentActivity.waitingResponse'));
        const { tools: initTools = [] } = await this.buildAllTools();

        let dataContext = '';
        if (this.injectContext) {
            dataContext = await this.injectContext();
        }

        const tarModel = options.model || model;

        if (this.memory.length > (options.maxMemoryLength || 30)) {
            this.memory = await this.summaryHistory(this.memory, options.maxMemoryLength || 30);
        }
        const userMsg = await this.prepareMessage(message);

        // this.push({
        //     role: 'user',
        //     content: initTools.length == 0 ? userMsg.content : `<user_input>\n\n${userMsg.content}\n\n</user_input>`,
        //     key: message._id
        // });

        let content = '';
        if (Array.isArray(userMsg.content)) {
            content = userMsg.content.map(p => p.text).join('\n');
        } else {
            content = userMsg.content;
        }

        this.push({
            role: 'user',
            content: initTools.length == 0 ? content : `<user_input>\n\n${content}\n\n</user_input>`,
            key: message._id
        });

        // Start new run: abort stale work, capture run token
        const runToken = this.startRun();

        // const isDeepseek = tarModel.toLowerCase().indexOf('deepseek') >= 0;
        const taskPrompt = taskExecListPrompt;
        let resMsg = this.buildChatMessage('', 'text');
        let isAppend = false;
        const maxLoopCount = 20;
        let loopCount = maxLoopCount;
        let autoResetCount = 0;
        try {
            while (true) {
                if (--loopCount <= 0) {
                    const lastMsg = this.memory[this.memory.length - 1];
                    const isStillRunning =
                        lastMsg?.role === 'tool' ||
                        (lastMsg?.role === 'assistant' &&
                            Array.isArray((lastMsg as any).tool_calls) &&
                            (lastMsg as any).tool_calls.length > 0);

                    if (isStillRunning && autoResetCount < 3) {
                        autoResetCount++;
                        loopCount = maxLoopCount;
                        setTyping(true);
                        setStatus('typing');
                        this.memory = await this.summaryHistory(
                            this.memory,
                            options.maxMemoryLength || 30
                        );
                        console.log(
                            `[onReceive] Auto reset loopCount, attempt ${autoResetCount}/3`
                        );
                    } else {
                        break;
                    }
                }

                if (this.context.mute) {
                    break;
                }
                // Check abort before each LLM request (stop/newChat)
                this.checkAborted(runToken);
                setTyping(true);
                setStatus('typing');

                const { tools = [], toolMap, installedToolDescription, availableToolDescription, skillDescription } = await this.buildAllTools();
                const instruction = await this.buildSystemInstruction({
                    dataContext,
                    installedToolDescription,
                    availableToolDescription,
                    skillDescription
                });

                const context: IMessageBody[] = []
                // if (IsSupportSystemRoleModel(tarModel)) {
                context.push({
                    role: 'user',
                    content: instruction
                })
                // }

                const tool_status = this.memory.filter(p => p.role == 'tool').map((task) => {
                    return `tool ${task.tool_call_id}, status:done`;
                }).join('\n');

                const prompt = template(taskPrompt, {
                    tool_status: tool_status || 'None',
                    tools: JSON.stringify(tools, null, 2)
                });

                const hisotry: IMessageBody[] = context.concat(this.memory).map((msg) => {
                    if (msg.role === 'assistant' && msg?.tool_calls?.length > 0) {
                        return {
                            role: 'assistant',
                            content: msg.content//`${msg.content}\n\n\`\`\`tools\n${JSON.stringify(msg?.tool_calls, null, 2)}\n\`\`\``
                        };
                    }
                    if (msg.role == 'tool') {
                        return {
                            role: 'user',
                            // name: msg.name,
                            content: `Call tool ${msg.name} ${msg.tool_call_id} result:\n\n${msg.content}.`
                        };
                    }

                    return msg;
                }).concat([
                    {
                        role: 'user',
                        content: prompt
                    }
                ]).reduce((prev, cur) => {
                    // merge user role
                    if (cur.role === 'user' && prev[prev.length - 1]?.role === 'user') {
                        // copy content,do not update origin
                        prev[prev.length - 1].content = prev[prev.length - 1].content + '\n\n' + cur.content;
                        // prev.push({
                        //     ...prev[prev.length - 1],
                        //     content: prev[prev.length - 1].content + '\n\n' + cur.content
                        // })
                    } else {
                        prev.push({
                            ...cur
                        });
                    }
                    return prev;
                }, []);

                // const messages = context
                //     .concat(hisotry);
                // console.log(messages)
                const messages = hisotry;
                let thinkingMsg: any;
                const startTypingTimer = () => {
                    if (this._typingTimer) return;
                    this._typingTimer = setTimeout(() => {
                        this._typingTimer = null;
                    }, 800);
                };
                const clearTypingTimer = () => {
                    if (this._typingTimer) {
                        clearTimeout(this._typingTimer);
                        this._typingTimer = null;
                    }
                };
                const result = await chat({
                    messages,
                    model: tarModel,
                    stream: true
                }, async (done: boolean, res: IChatResult, abort) => {
                    this.abort = abort;

                    if (!res || (!res.content && !res.reasoning_content && (!res.images || res.images.length == 0))) {
                        return;
                    }

                    if (res.reasoning_content) {
                        // Reset timer: reasoning content is arriving
                        clearTypingTimer();
                        if (!res.content && !res.images && (!res.tool_calls || res.tool_calls.length === 0)) {
                            if (!thinkingMsg) {
                                thinkingMsg = showMessage('', 'thinking');
                            }
                            thinkingMsg.update(res.reasoning_content)
                        } else {
                            if (thinkingMsg) {
                                thinkingMsg.succeeded(res.reasoning_content)
                            }
                        }
                    }

                    const content = res.content || "";

                    // Reset timer: content is arriving
                    if (content.trim() || (res.images && res.images.length > 0)) {
                        clearTypingTimer();
                    }

                    if (!done && (content.trim() || (res.images && res.images.length > 0))) {
                        if (!isAppend) {
                            setStatus('processing');
                            resMsg.content = content
                            appendMsg(resMsg);
                            isAppend = true;
                        } else {
                            resMsg.content = content
                            updateMsg(resMsg._id, resMsg);
                        }
                    }
                    if (done) {
                        clearTypingTimer();
                        setStatus('done');
                        if (res.content) {
                            resMsg.content = content
                            updateMsg(resMsg._id, resMsg);
                        }
                        if (res?.images?.length > 0) {
                            const imgStr = res.images.map((img: any) => {
                                return `![image](${img?.image_url?.url})`
                            }).join('\n');
                            resMsg.content = content ? content + '\n\n' + imgStr : imgStr;
                            // Image-only: images may arrive in done before message exists —
                            // append first for _id, then update; else updateMsg(undefined) skips image
                            if (!isAppend) {
                                appendMsg(resMsg);
                                isAppend = true;
                            } else {
                                updateMsg(resMsg._id, resMsg);
                            }
                        }
                        isAppend = false;
                        resMsg = this.buildChatMessage('', 'text');
                        return;
                    }

                    // Start timer: if no content/reasoning for 800ms, show typing indicator
                    if (!this._typingTimer && !(res.tool_calls && res.tool_calls.length > 0)) {
                        startTypingTimer();
                    }
                });
                clearTypingTimer();
                setTyping(true);
                const content = result.content;
                console.log(content)
                let toolsList = extractToolJsonDataFromMd(content);

                // No tools parsed but action fence present — try JSON repair
                if (!toolsList && (content.includes('<function_calls>'))) {
                    try {
                        const fixedJson = await this.fixJsonFormat(content);
                        toolsList = extractToolJsonDataFromMd(fixedJson);
                    } catch (error) {
                        // JSON repair failed — ask user to retry
                        this.push({
                            role: 'assistant',
                            content: content
                        });
                        this.push({
                            role: 'user',
                            content: 'Parse tools json failed, please check the format of json,code,markdown or LaTeX, and output right version.'
                        });
                        continue;
                    }
                }

                const res = {
                    tools: Array.isArray(toolsList) ? toolsList : (toolsList ? [toolsList] : null)
                };
                // console.log(res)
                if ((res.tools && res.tools.length > 0)) {
                    const tool_calls: ToolFunctinCall[] = res.tools.map((tool: any) => {
                        return {
                            id: tool.id,
                            type: 'function',
                            function: {
                                name: tool.function.name,
                                arguments: JSON.stringify(tool.function.parameters)
                            }
                        };

                    });
                    // const tool_calls: ToolFunctinCall[] = res.tools;
                    // const toolCalls = tool_calls.filter(p => toolMap[p.function.name]);
                    const validCalls = tool_calls.filter(p => toolMap[p.function.name]);
                    const invalidCalls = tool_calls.filter(p => !toolMap[p.function.name]);

                    if (invalidCalls.length > 0) {
                        const invalidNames = invalidCalls.map(p => p.function.name).join(', ');
                        this.push({
                            role: 'user',
                            content: `You can't use tool ${invalidNames} before you get schema of it, you must use the 'siege' tool with command 'tool install <tool_name>' to load the schema first.`
                        });
                    }

                    if (validCalls && validCalls.length > 0) {
                        await this.handleToolCall(message, { ...result, tool_calls: validCalls }, toolMap, dataContext, runToken);
                    }

                } else {
                    if (result?.reasoning_content && !result.content) {
                        // Thinking truncated (max_tokens) with no final content/tool_calls
                        this.push({
                            role: 'assistant',
                            content: '',
                            reasoning_content: result.reasoning_content
                        });
                        if (result.finish_reason === 'length') {
                            continue;
                        }
                    } else {
                        if (result?.images?.length > 0) {
                            this.push({
                                role: 'assistant',
                                content: result.content || '',
                                images: result.images,
                                reasoning_content: result.reasoning_content
                            });
                        } else {
                            this.push({
                                role: 'assistant',
                                content: result.content || '',
                                reasoning_content: result.reasoning_content
                            });
                        }
                    }
                    console.warn('[handleByReact] Unhandled result branch:', JSON.stringify(result, null, 2));
                    break;
                }
            }
        } catch (error) {
            if (error.name === 'AbortError') {
                console.log('Fetch aborted:')
                return;
            }
            throw error;
        } finally {
            setAgentActivity?.(null);
            setTyping(false);
            setStatus('done');
        }
    }
}

export interface IAgentToolItem { id: string, name: string, icon?: string, enable: boolean }

export interface IAgentTools {
    agentTools: IAgentToolItem[];
    colAgents: IAgentToolItem[];
    setAgentTool: (name: string, enable: boolean) => void;
    setColAgent: (name: string, enable: boolean) => void;
    setAgentTools: (list: IAgentToolItem[]) => void;
    setColAgents: (list: IAgentToolItem[]) => void;
    reset: () => void;
}

export type IChatStatus = 'typing' | 'processing' | 'done';
export type IPreview = { title: string, component: React.ReactNode, className?: string };
export type IQuickPrompt = {
    id: string;
    name: string;
    prompt: string;
    order: number;
    isOfficial: boolean;
}
export type ChatState = {
    platform: Platform;
    text: string;
    loading: boolean;
    typing: boolean;
    plugins: IChatPlugin[];
    setPlugins?: (plugins: IChatPlugin[]) => void;
    plugin: IChatPlugin;
    setPlugin?: (plugin: IChatPlugin) => void;
    messages: IChatMessage[];
    replies: QuickReplyItem[];
    quickReply: (item: QuickReplyItem, index: number) => void;
    appendMsg: (message: IChatMessage) => void;
    deleteMsg: (id: string) => void;
    resetList: (message?: IChatMessage[]) => void;
    setTyping: (typing: boolean) => void;
    prependMsgs: (messages: IChatMessage[]) => void;
    updateMsg: (messageId: string, messages: ChatMessageWithoutId) => void;
    sendMsg: (message: IChatMessage) => void;
    setText: (content: string) => void;
    chat: (body: IChatBody, callback?: (done: boolean, result: IChatResult, stop: () => void) => void) => Promise<IChatResult>;
    completions?: (body: ICompletionsBody) => Promise<string>;
    placeholder?: string;
    setPlaceholder?: (placeholder: string) => void;
    user: IUserState;
    docType?: DocType;
    mode: { [x: string]: ModeType };
    setMode?: (agent: string, mode: ModeType) => void;
    mute?: boolean;
    setMute?: (mute?: boolean) => void;
    model?: GptModel,
    setModel?: (model: GptModel) => void;
    currentProject?: IProject | null;
    setCurrentProject?: (project: IProject | null) => void;
    projects?: IProject[];
    setProjects?: (projects: IProject[]) => void;
    projectsLoading?: boolean;
    loadProjects?: () => Promise<IProject | null>;
    enableThinking?: boolean;
    setEnableThinking?: (enable: boolean) => void;
    provider?: string,
    setProvider?: (provider: string) => void;
    setApiKey?: (provider: string, apiKey: string) => void;
    setBaseUrl?: (provider: string, baseUrl: string) => void;
    getApiKey?: (provider: string) => Promise<string>;
    getBaseUrl?: (provider: string) => Promise<string>;
    /** @deprecated Use dataContextItems */
    dataContext?: string;
    /** @deprecated Use setDataContextItems/mergeDataContextItems */
    setDataContext?: (dataContext: string) => void;
    /** Structured context items (new API) */
    dataContextItems?: DataContextItem[];
    /** Set structured context items (new API) */
    setDataContextItems?: (items: DataContextItem[]) => void;
    /** Merge by type: same type replaces; different types append */
    mergeDataContextItems?: (items: DataContextItem[]) => void;
    /** Remove context items by type */
    removeDataContextItemByType?: (type: string) => void;
    /** Remove one context item by index */
    removeDataContextItemByIndex?: (index: number) => void;
    removeDataContextItemsBySourceInstanceId?: (sourceInstanceId: string) => void;
    dataAsContext: boolean;
    setDataAsContext?: (dataAsContext: boolean) => void;
    tools: ITool[];
    agentTools: IAgentToolItem[];
    colAgents: IAgentToolItem[];
    setAgentTool: (name: string, enable: boolean) => void;
    setColAgent: (name: string, enable: boolean) => void;
    setAgentTools: (list: IAgentToolItem[]) => void;
    setColAgents: (list: IAgentToolItem[]) => void;
    newChat?: () => void;
    /** Stop streaming and tasks; keep messages; user can send more */
    stopChat?: () => void;
    status?: IChatStatus;
    setStatus?: (status: IChatStatus) => void;
    agentActivity?: string | null;
    setAgentActivity?: (label: string | null) => void;
    /**
     * Append a tool / assistant bubble. `msgId` (5th arg) is the server-assigned
     * chat-message id from the agent-loop event stream: adopting it makes the
     * client and the server persist the SAME row (idempotent upsert).
     */
    showMessage?: (message: string | React.ReactNode, role?: 'tool' | 'assistant' | 'thinking', type?: ChatMessageType, toolMeta?: ToolMessageMeta, msgId?: string) => ({
        delete?: () => void,
        update?: (message: string | React.ReactNode) => void,
        setMeta?: (partial: Partial<ToolMessageMeta>) => void,
        succeeded?: (result?: string, durationMs?: number) => void,
        failed?: (error: string) => void
    });
    fileList?: File[];
    setFileList?: (fileList: File[]) => void;
    preview?: IPreview;
    setPreview?: (preview: IPreview) => void;
    loadAgents?: () => Promise<void>;
    prompts?: IQuickPrompt[];
    loadPrompts?: () => Promise<void>;
    /** MCP Registry — connects to the MCP Gateway and manages tool discovery */
    mcpRegistry?: MCPRegistry;
    /** Update the MCP Gateway URL and reconnect */
    setMCPGatewayUrl?: (url: string) => void;
    /** Add a user-specified MCP server (direct connection, persisted to localStorage) */
    addUserMCPServer?: (config: {
      name: string;
      description?: string;
      tag?: string;
      locale?: string | null;
      url: string;
      authRequired?: boolean;
      authWebsite?: string;
      authHeaders?: Record<string, string>;
    }) => any;
    /** Remove a user-added MCP server */
    removeUserMCPServer?: (serverId: string) => void;
    tasks?: SiegeTask[];
    setTasks?: React.Dispatch<React.SetStateAction<SiegeTask[]>>;

    // ─── Tree view ───────────────────────────────
    /** Tree for current conversation (null = tree mode off) */
    chatTree?: IChatTree | null;
    setChatTree?: React.Dispatch<React.SetStateAction<IChatTree | null>>;
    /** View mode */
    viewMode?: 'linear' | 'tree' | 'trace';
    setViewMode?: (mode: 'linear' | 'tree') => void;
    /** Select tree node / switch branch */
    switchBranch?: (nodeId: string) => void;
    /** Branch at message/node; focus new branch and wait for input */
    forkBranch?: (nodeId: string) => void;
    /**
     * Record that a conversation's history is now written by the server-side
     * agent loop (single-writer model): the store's saveChatHistory skips
     * conversations marked here so a client full-sync cannot replace rows the
     * server wrote while no client was attached.
     */
    markServerAgentRun?: (sessionId: string) => void;
    /** Initialize tree */
    initTree?: (conversationId: string) => void;
    /** Build tree from linear messages when enabling tree mode */
    initTreeFromMessages?: (conversationId: string, messages: IChatMessage[], memory: IMessageBody[]) => void;
    /** Clear tree */
    clearTree?: () => void;
    /** Restore tree from storage snapshot */
    restoreTree?: (snapshot: IChatTreeSnapshot, messages: IChatMessage[], memory: IMessageBody[]) => void;
    /** Map message id to tree node id */
    getNodeIdByMsgId?: (msgId: string) => string | undefined;

    /** Outbound user message queue (manual after Stop) */
    outboundQueue?: import('chat-list/hook/useOutboundMessageQueue').OutboundQueueItem[];
    executeOutboundMessage?: (queueId: string) => void | Promise<void>;
    removeOutboundMessage?: (queueId: string) => void;
    /** Resume auto-processing queued messages after Stop */
    resumeOutboundQueue?: () => void | Promise<void>;
    outboundDispatchPaused?: boolean;
    /** Stop agent; keep queue without auto-continue */
    stopAgent?: () => void;
};
