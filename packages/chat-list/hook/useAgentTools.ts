import { useEffect } from 'react';
import { AGENT_TOOL, setLocalStore } from 'chat-list/local/local';
import { IAgentTools, IChatPlugin, IAgentToolItem, DocType, ITool } from 'chat-list/types/plugin';
import { snakeToWords } from 'chat-list/utils';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';


export default function useAgentTools(plugin: IChatPlugin, plugins: IChatPlugin[], docType: DocType, tools: ITool[]): IAgentTools {
    // agentTools / colAgents 状态在 agent-store；这里只保留副作用（localStorage 持久化、按 plugin 初始化）
    const agentTools = useAgentStore((s) => s.agentTools);
    const colAgents = useAgentStore((s) => s.colAgents);
    const setAgentToolsState = useAgentStore((s) => s.setAgentTools);
    const setAgentTool = useAgentStore((s) => s.setAgentTool);
    const setColAgent = useAgentStore((s) => s.setColAgent);
    const setColAgents = useAgentStore((s) => s.setColAgents);

    const init = async () => {
        if (plugin.tools && plugin.tools.length > 0) {
            const toolList = plugin.tools.filter(name => tools.some(tool => tool.name == name));
            const list = toolList.map((id) => {
                return {
                    id,
                    name: id,
                    enable: true
                };
            });
            setAgentToolsState(list);
        } else {
            setAgentToolsState([]);
        }
    };

    const setAgentToolLocal = (tls: IAgentToolItem[]) => {
        setAgentToolsState(tls);
        setLocalStore(`${docType}_${AGENT_TOOL}_${plugin.action}`, tls);
    };

    const reset = () => {
        const pluginTools = plugin.tools;
        setAgentToolsState(pluginTools.map((name) => {
            return {
                id: name,
                name: snakeToWords(name),
                enable: true
            };
        }));
    };

    useEffect(() => {
        if (!plugin) {
            return;
        }
        init();
    }, [plugin, docType, tools]);

    return {
        agentTools,
        colAgents,
        setAgentTool,
        setColAgent,
        setAgentTools: setAgentToolLocal,
        setColAgents,
        reset
    };
}
