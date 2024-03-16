import React, { useEffect, useState } from 'react'
import Modal from 'chat-list/components/modal'
import Tooltip from '../tooltip';
import { Loader2, Settings } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import userApi from '@api/user'
import { USER_SET_OPENAI_API_KEY, USER_SET_OPENAI_API_HOST, USER_SET_APP_ID } from 'chat-list/config/openai';
import { useTranslation } from 'react-i18next';
import Button from '../button';
import { setLocalStore } from 'chat-list/local/local';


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
        await userApi.setUserProperty(USER_SET_OPENAI_API_KEY, setting.apiKey || '');
        await userApi.setUserProperty(USER_SET_OPENAI_API_HOST, setting.apiHost || '');
        await userApi.setUserProperty(USER_SET_APP_ID, setting.appId || '');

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
        const appId = await userApi.getUserProperty(USER_SET_APP_ID);
        setSetting({ ...setting, apiKey, apiHost, appId });
        setLoading(false);
    }

    const onValueChange = (name: string, e: any) => {
        setSetting({ ...setting, [name]: e.target.value });
    }

    return (
        <>
            <Tooltip tip={t('common.setting', 'Setting')}>
                <Settings className="ml-1" width={16} height={16} onClick={onOpen} />
            </Tooltip>
            <Modal title={t('common.setting', 'Setting')}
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
                                <h3 className="input-label">API KEY</h3>
                                <Input placeholder={'API KEY'} value={setting.apiKey} onChange={onValueChange.bind(null, 'apiKey')} />
                            </div>
                            <div className="p-1">
                                <h3 className="input-label">API BASE URL</h3>
                                <Input placeholder={'API BASE URL'} value={setting.apiHost} onChange={onValueChange.bind(null, 'apiHost')} />
                            </div>
                            <div className="p-1">
                                <h3 className="input-label">APP ID</h3>
                                <Input placeholder={'APP ID'} value={setting.appId} onChange={onValueChange.bind(null, 'appId')} />
                            </div>
                        </>

                    )
                }

                <p className="px-1" dangerouslySetInnerHTML={{
                    __html: t('common.api_setting_notes', '')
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
