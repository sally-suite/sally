import React, { useEffect, useState } from 'react'
import Modal from 'chat-list/components/modal'
import Tooltip from '../tooltip';
import { Loader2 } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import userApi from '@api/user'
import { USER_SET_OPENAI_API_KEY, USER_SET_OPENAI_API_HOST } from 'chat-list/config/openai';
import Icon from '../icon';
import { useTranslation } from 'react-i18next';
import { setLocalStore } from 'chat-list/local/local';


export default function index() {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const [apiKey, setApiKey] = useState('');
    const [apiHost, setApiHost] = useState('')
    const [loading, setLoading] = useState(false);
    const onOpen = async () => {
        setOpen(true);
        await loadKey();
    }
    const onConfirm = async () => {
        setLocalStore(USER_SET_OPENAI_API_KEY, apiKey || '');
        setLocalStore(USER_SET_OPENAI_API_HOST, apiHost || 'https://api.openai.com');
        await userApi.setUserProperty(USER_SET_OPENAI_API_KEY, apiKey || '');
        await userApi.setUserProperty(USER_SET_OPENAI_API_HOST, apiHost || 'https://api.openai.com');
        setOpen(false);
    }

    const loadKey = async () => {
        setLoading(true);
        const openAIKey = await userApi.getUserProperty(USER_SET_OPENAI_API_KEY);
        const openAIHost = await userApi.getUserProperty(USER_SET_OPENAI_API_HOST);
        setLocalStore(USER_SET_OPENAI_API_KEY, openAIKey || '');
        setLocalStore(USER_SET_OPENAI_API_HOST, openAIHost || 'https://api.openai.com');
        setApiKey(openAIKey);
        setApiHost(openAIHost);
        setLoading(false);
    }

    const onApiKeyChange = (e: any) => {
        setApiKey(e.target.value);
    }

    const onApiHostChange = (e: any) => {
        setApiHost(e.target.value);
    }

    return (
        <>
            <Tooltip tip={t('common.set_openai_key', 'Set OpenAI Key')}>
                <Icon name='openai' className="ml-1" style={{
                    width: 16,
                    height: 16
                }} onClick={onOpen} />
            </Tooltip>
            <Modal title={t('common.set_openai_key', 'Set OpenAI Key')}
                open={open} showConfirm={true}
                showClose={false}
                confirmText={t('common.confirm', 'Confirm')}
                onConfirm={onConfirm}
                onClose={() => setOpen(false)}
            >
                {
                    loading && (
                        <div className='flex flex-row justify-center'>
                            <Loader2 className="ml-1 rotate" width={16} height={16} />
                        </div>
                    )
                }
                {
                    !loading && (
                        <>
                            <div className="p-1">
                                <h3 className="label">OPEN AI KEY</h3>
                                <Input placeholder={'OPEN AI KEY'} value={apiKey} onChange={onApiKeyChange} />
                            </div>
                            <div className="p-1">
                                <h3 className="label">OPEN AI BASE URL</h3>
                                <Input placeholder={'OPEN AI BASE URL'} value={apiHost} onChange={onApiHostChange} />
                            </div>
                        </>

                    )
                }

                <p className="px-1" dangerouslySetInnerHTML={{
                    __html: t('common.openai_setting_notes', '')
                }}>

                </p>
            </Modal>
        </>
    )
}
