import React, { useEffect, useState } from 'react'
import useLocalStore from './useLocalStore';
import { AGENT_AGENT, AGENT_TOOL, getLocalStore } from 'chat-list/local/local';
import { IAgentTools, IChatPlugin, IAgentToolItem } from 'chat-list/types/plugin';
import { snakeToWords } from 'chat-list/utils';


export default function useAgentTools(plugin: IChatPlugin, plugins: IChatPlugin[]): IAgentTools {
    const { value: agentTools, setValue: setAgentTools } = useLocalStore(`${AGENT_TOOL}_${plugin.action}`, null);
    const { value: colAgents, setValue: setColAgents } = useLocalStore(`${AGENT_AGENT}_${plugin.action}`, null);
    const setAgentTool = (id: string, enable: boolean) => {
        // 设置当前插件的agentTools
        const list = agentTools?.map((item: IAgentToolItem) => {
            if (item.id === id) {
                return { ...item, enable }
            }
            return item;
        });
        setAgentTools(list);
    }
    const setColAgent = (id: string, enable: boolean) => {
        // 设置当前插件的colAgents
        const list = colAgents?.map((item: IAgentToolItem) => {
            if (item.id === id) {
                return { ...item, enable }
            }
            return item;
        })
        setColAgents(list);
    }
    const init = () => {
        const tools = plugin.tools;
        const agentTools: IAgentToolItem[] = getLocalStore(`${AGENT_TOOL}_${plugin.action}`)
        if (!agentTools) {
            setAgentTools(tools.map((name) => {
                return {
                    id: name,
                    name: snakeToWords(name),
                    enable: true
                }
            }));
        } else {
            const newList = agentTools.filter(p => {
                return tools.find(name => p.id === name)
            }).concat(tools.filter(p => {
                return !agentTools.find(item => item.id === p)
            }).map((name) => {
                return {
                    id: name,
                    name: snakeToWords(name),
                    enable: true
                }
            }))
            setAgentTools(newList)
        }
        const agents = plugin.agents;
        const colAgents = getLocalStore(`${AGENT_AGENT}_${plugin.action}`)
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
    }, [plugin])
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
