import React from 'react';
import AgentForm from 'chat-list/components/agent-form';
import userApi from '@api/user';
import PageHeader from 'chat-list/components/header'
import { useNavigate } from 'react-router-dom';
import toast from 'chat-list/components/ui/use-toast'
export default function index() {
    const navigate = useNavigate();

    const onSubmit = async (data: any) => {
        await userApi.addAgent(data)
        toast.show('Create agent successfully')
        navigate('/')
    }
    const onBack = () => {
        navigate('/')
    }
    return (
        <div>
            <PageHeader className='sticky left-0 right-0 top-0 z-10' onBack={onBack} title='Create Agent' />
            <div className='p-2'>
                <AgentForm onSubmit={onSubmit} />
            </div>
        </div>
    )
}
