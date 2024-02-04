import React, { useEffect } from 'react'
import useLocalStore from './useLocalStore';
import { AGENT_AGENT, AGENT_TOOL } from 'chat-list/local/local';
import { IAgentTools, IChatPlugin, IToolItem } from 'chat-list/types/plugin';
import { snakeToWords } from 'chat-list/utils';


export default function useAgentTools(plugin: IChatPlugin, plugins: IChatPlugin[]): IAgentTools {
    const { value: agentTools, setValue: setAgentTools } = useLocalStore(`${AGENT_TOOL}_${plugin.action}`, null);
    const { value: colAgents, setValue: setColAgents } = useLocalStore(`${AGENT_AGENT}_${plugin.action}`, null);

    const setAgentTool = (id: string, enable: boolean) => {
        // 设置当前插件的agentTools
        const list = agentTools?.map((item: IToolItem) => {
            if (item.id === id) {
                return { ...item, enable }
            }
            return item;
        });
        setAgentTools(list);
    }
    const setColAgent = (id: string, enable: boolean) => {
        // 设置当前插件的colAgents
        const list = colAgents?.map((item: IToolItem) => {
            if (item.id === id) {
                return { ...item, enable }
            }
            return item;
        })
        setColAgents(list);
    }
    const init = () => {
        const tools = plugin.tools;
        if (!agentTools) {
            setAgentTools(tools.map((name) => {
                return {
                    id: name,
                    name: snakeToWords(name),
                    enable: true
                }
            }));
        } else {
            const list = tools.map((id) => {
                const item = (agentTools as IToolItem[]).find(p => p.id == id);
                if (item) {
                    return { ...item, enable: item.enable }
                }
                return {
                    id: id,
                    name: snakeToWords(id),
                    enable: true
                };
            });
            setAgentTools(list);
        }
        const agents = plugin.agents;
        if (!colAgents) {
            setColAgents(agents.map((name) => {
                const plg = plugins.find(p => p.action == name);
                return {
                    id: plg.action,
                    icon: plg.icon,
                    name: plg.name,
                    enable: true
                }
            }));

        } else {
            const list = agents.map((id) => {
                const item = (colAgents as IToolItem[]).find(p => p.id == id);
                if (item) {
                    return { ...item, enable: item.enable }
                }
                const plg = plugins.find(p => p.action == id);
                return {
                    id: plg.action,
                    icon: plg.icon,
                    name: plg.name,
                    enable: true
                }
            });
            setColAgents(list)
        }
    }
    const reset = () => {
        const tools = plugin.tools;
        setAgentTools(tools.map((name) => {
            return {
                id: name,
                name: snakeToWords(name),
                enable: true
            }
        }));

        const agents = plugin.agents;
        setColAgents(agents.map((name) => {
            const plg = plugins.find(p => p.action == name);
            return {
                id: plg.action,
                icon: plg.icon,
                name: plg.name,
                enable: true
            }
        }));
    }
    useEffect(() => {
        init();
    }, [])
    return {
        agentTools,
        colAgents,
        setAgentTool,
        setColAgent,
        setAgentTools,
        setColAgents,
        reset
    }
}
