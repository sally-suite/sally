import { useEffect, useState } from 'react';
import { AGENT_TOOL, setLocalStore } from 'chat-list/local/local';
import { IAgentTools, IChatPlugin, IAgentToolItem, DocType, ITool } from 'chat-list/types/plugin';
import { snakeToWords } from 'chat-list/utils';


export default function useAgentTools(plugin: IChatPlugin, plugins: IChatPlugin[], docType: DocType, tools: ITool[]): IAgentTools {
    const [colAgents, setColAgents] = useState<IAgentToolItem[]>([]);
    const [agentTools, setAgentTools] = useState<IAgentToolItem[]>([]);

    const setAgentTool = (id: string, enable: boolean) => {
        if (enable) {
            if (agentTools.find(item => item.id === id)) {
                return;
            }
            setAgentTools([...agentTools, { id, enable }]);
        } else {
            setAgentTools(agentTools.filter((item: IAgentToolItem) => item.id !== id));
        }
    };

    const setColAgent = (id: string, enable: boolean) => {
        const list = colAgents?.map((item: IAgentToolItem) => {
            if (item.id === id) {
                return { ...item, enable };
            }
            return item;
        });
        setColAgents(list);
    };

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
            setAgentTools(list);
        } else {
            setAgentTools([]);
        }
    };

    const setAgentToolLocal = (tls: IAgentToolItem[]) => {
        setAgentTools(tls);
        setLocalStore(`${docType}_${AGENT_TOOL}_${plugin.action}`, tls);
    };

    const reset = () => {
        const pluginTools = plugin.tools;
        setAgentTools(pluginTools.map((name) => {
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