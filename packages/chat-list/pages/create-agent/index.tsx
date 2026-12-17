import React, { useEffect, useRef, useState } from 'react';
import AgentForm from 'chat-list/components/agent-form';
import userApi from '@api/user';
import PageHeader from 'chat-list/components/header';
import { useNavigate, useParams } from 'react-router-dom';
import toast from 'chat-list/components/ui/use-toast';
import ChatList from 'chat-list/components/chat-list';
import CustomePlugin, { CustomAgent } from 'chat-list/plugins/custom';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { IAgent } from 'chat-list/types/agent';
import Loading from 'chat-list/components/loading-logo';

/** Create or edit a custom agent (/create-agent, /setting/:id). */
export default function CreateAgent() {
    const plugins = useAgentStore((s) => s.plugins);
    const setPlugins = useAgentStore((s) => s.setPlugins);
    const resetList = useSessionStore((s) => s.resetList);
    const setPlugin = chatActions.setPlugin;
    const docType = chatActions.docType;
    const loadAgents = chatActions.loadAgents;
    const [loading, setLoading] = useState(true);
    const [agent, setAgent] = useState<IAgent>();
    const pluginList = useRef(plugins);
    const navigate = useNavigate();
    const params = useParams();

    const onSubmit = async (data: any) => {
        if (!params.id) {
            // New agent: persist and inject into plugin list
            const conf = await userApi.addAgent({
                type: docType,
                ...data
            }) as any;

            const agent = new CustomAgent(conf);

            const list = plugins.filter(p => p.id !== 'new').concat(agent);

            navigate('/');

            setTimeout(() => {
                setPlugins(list);
                setPlugin(agent);
            }, 1000)

        } else {
            // Update existing agent
            await userApi.updateAgent({
                id: params.id,
                type: docType,
                ...data
            });
            onBack();
            toast.show('Update agent successfully');
        }
    };
    const onFormChange = (values: any) => {
        if (!values.name) {
            return;
        }
        resetList([]);
        const plg = new CustomePlugin({
            id: 'new',
            ...values
        });
        setPlugin(plg);
        const plgs = pluginList.current;
        setPlugins(plgs.concat([plg]));
    };
    const onBack = async () => {
        await loadAgents();
        navigate('/');
    };
    const init = async () => {

        setLoading(true);
        if (params.id) {
            const result = await userApi.getAgent(params.id);
            const plg = new CustomePlugin(result);
            setPlugin(plg);
            setAgent(result);
        }
        setLoading(false);
    };
    useEffect(() => {
        init();
    }, []);

    if (loading) {
        return (
            <div className={'flex fixed flex-col h-screen top-0 bottom-0 right-0 left-0 z-50 bg-white dark:bg-card items-center justify-center'}>
                <Loading />
            </div>
        );
    }
    return (
        <div className='flex flex-row h-screen overflow-hidden pt-8 dark:bg-card dark:text-foreground'>
            <PageHeader className=' fixed top-0 right-0 left-0 z-20 ' onBack={onBack} title='Create Agent' />
            <AgentForm docType={docType} value={agent} className='w-full sm:w-1/2 p-0 shrink-0 h-auto bg-white dark:bg-card' onSubmit={onSubmit} onChange={onFormChange} />
            <ChatList className='sm:w-1/2 p-0 shrink-0 h-auto border-l dark:border-gray-700 hidden sm:inline-flex' />
        </div>
    );
}
