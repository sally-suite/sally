import React, { useState } from 'react';
import AgentForm from 'chat-list/components/agent-form';
import userApi from '@api/user';
import PageHeader from 'chat-list/components/header'
import { useNavigate } from 'react-router-dom';
import toast from 'chat-list/components/ui/use-toast';
import ChatList from 'chat-list/components/chat-list'
import CustomePlugin from 'chat-list/plugins/custom'
import useChatState from 'chat-list/hook/useChatState';

export default function index() {
    // const [plugin, setPlugin] = useState(null);
    const { setPlugins, plugin, setPlugin, plugins } = useChatState();
    const navigate = useNavigate();

    const onSubmit = async (data: any) => {
        console.log(data)
        // await userApi.addAgent(data)
        // toast.show('Create agent successfully')
        // navigate('/')
        setPlugin(new CustomePlugin(data));

    }
    const onFormChange = (values: any) => {
        if (!values.name) {
            return;
        }
        const plg = new CustomePlugin(values);
        setPlugin(plg);
        const sally = plugins.find(p => p.action === 'sally')
        setPlugins([sally, plg])
        console.log('form change')
    }
    const onBack = () => {
        navigate('/')
    }
    return (
        <div className='flex flex-col h-screen overflow-hidden'>
            <PageHeader className=' ' onBack={onBack} title='Create Agent' />
            <div className='flex flex-row flex-1 items-stretch overflow-auto'>
                {/* <div className='flex-1 p-2 shrink-0 overflow-auto'>
                   
                </div> */}
                <AgentForm onSubmit={onSubmit} className='flex-1' onChange={onFormChange} />
                <ChatList className='flex-1 p-0 shrink-0 h-auto border-l hidden sm:inline-flex' />
            </div>
        </div>
    )
}
