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
import Button from '../button';


export default function index() {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const [setting, setSetting] = useState<{ apiKey: string, apiHost: string, appId: string }>({
        apiHost: '',
        appId: '',
        apiKey: ''
    })

    const [loading, setLoading] = useState(false);
    const onOpen = async () => {
        setOpen(true);
        await loadKey();
    }
    const onConfirm = async () => {
        setLocalStore(USER_SET_OPENAI_API_KEY, setting.apiKey || '');
        setLocalStore(USER_SET_OPENAI_API_HOST, setting.apiHost || 'https://api.openai.com/v1');
        await userApi.setUserProperty(USER_SET_OPENAI_API_KEY, setting.apiKey || '');
        await userApi.setUserProperty(USER_SET_OPENAI_API_HOST, setting.apiHost || 'https://api.openai.com/v1');
        setOpen(false);
    }

    const onClear = async () => {
        setLocalStore(USER_SET_OPENAI_API_KEY, '');
        setLocalStore(USER_SET_OPENAI_API_HOST, '');
        await userApi.setUserProperty(USER_SET_OPENAI_API_KEY, '');
        await userApi.setUserProperty(USER_SET_OPENAI_API_HOST, '');
        setSetting({ ...setting, apiKey: '', apiHost: '' });
        // setOpen(false);
    }

    const loadKey = async () => {
        setLoading(true);
        const apiKey = await userApi.getUserProperty(USER_SET_OPENAI_API_KEY);
        const apiHost = await userApi.getUserProperty(USER_SET_OPENAI_API_HOST);
        setLocalStore(USER_SET_OPENAI_API_KEY, apiKey || '');
        setLocalStore(USER_SET_OPENAI_API_HOST, apiHost || 'https://api.openai.com/v1');
        setSetting({ ...setting, apiKey, apiHost });
        setLoading(false);
    }

    const onValueChange = (name: string, e: any) => {
        setSetting({ ...setting, [name]: e.target.value });
    }
    return (
        <>
            <Tooltip tip={t('common.set_openai_key', 'Set OpenAI Key')}>
                <Icon name='openai' className="ml-1" style={{
                    width: 16,
                    height: 16
                }} onClick={onOpen} />
            </Tooltip>
            <Modal
                title={t('common.set_openai_key', 'Set OpenAI Key')}
                open={open}
                showConfirm={false}
                showClose={false}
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
                                <h3 className="input-label">OPEN AI KEY</h3>
                                <Input placeholder={'OPEN AI KEY'} value={setting.apiKey} onChange={onValueChange.bind(null, 'apiKey')} />
                            </div>
                            <div className="p-1">
                                <h3 className="input-label">OPEN AI BASE URL</h3>
                                <Input placeholder={'https://api.openai.com/v1'} value={setting.apiHost} onChange={onValueChange.bind(null, 'apiHost')} />
                            </div>
                        </>

                    )
                }

                <p className="px-1" dangerouslySetInnerHTML={{
                    __html: t('common.openai_setting_notes', '')
                }}>

                </p>
                <div className='p-1 flex flex-row space-x-1'>
                    <Button onClick={onConfirm}>
                        {t('common.confirm', 'Confirm')}
                    </Button>
                    <Button variant="secondary" onClick={onClear} >
                        {t('common.clear', 'Clear')}
                    </Button>
                </div>
            </Modal>
        </>
    )
}
