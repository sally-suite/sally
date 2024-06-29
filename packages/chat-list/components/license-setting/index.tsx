import React, { useContext, useEffect, useState } from 'react'
import Modal from 'chat-list/components/modal'
import Tooltip from '../tooltip';
import { Loader2, KeyRound } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import { getLicenseConfig, setLicenseConfig, setToken } from 'chat-list/local/local';
// import userApi from '@api/user'
import userApi from '@api/user';
import { UserContext } from 'chat-list/store/userContext';
import { useTranslation } from 'react-i18next'
import useChatState from 'chat-list/hook/useChatState';
import { buildChatMessage } from 'chat-list/utils';
import CardLicense from 'chat-list/components/card-license';

const memStore = {
    init: false
}

export default function LicenseSetting() {
    const { user, setUserState, loading: authLoading, updatePoints } = useContext(UserContext);
    const { appendMsg } = useChatState();
    const [open, setOpen] = useState(false);
    const [licenseKey, setLicenseKey] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const { t } = useTranslation('base');
    const onOpen = async () => {
        setOpen(true);
        await loadKey();
    }
    const onConfirm = async () => {
        try {
            setError('')
            const token = await userApi.login(licenseKey);
            // console.log(token)
            setToken(token);
            await setLicenseConfig(licenseKey || '')
            setUserState({
                isAuthenticated: true
            })
            setOpen(false);
        } catch (e) {
            setError(e.message);
        }

    }

    const loadKey = async () => {
        setLoading(true);
        const LicenseKey = await getLicenseConfig();
        setLicenseKey(LicenseKey);
        setLoading(false);
    }

    const onValueChange = (e: any) => {
        setLicenseKey(e.target.value);
    }

    const showKey = async () => {
        // const licenseKey = await getLicenseConfig();
        // appendMsg(buildChatMessage(<CardLicense licenseKey={licenseKey} />, 'card', 'assistant'))
        setLoading(true);
        const LicenseKey = await getLicenseConfig();
        setLicenseKey(LicenseKey);
        setLoading(false);
        setOpen(true)
    }

    const checkKey = async () => {
        const LicenseKey = await getLicenseConfig();
        if (!LicenseKey) {
            setOpen(true);
            if (memStore.init) {
                return;
            }
            memStore.init = true;
            // appendMsg(buildChatMessage(<CardLicense />, 'card', 'assistant'))
        }
    }


    useEffect(() => {
        if (!authLoading) {
            checkKey();
        }
    }, [authLoading])
    return (
        <>
            <Tooltip tip={t('common.license.title')}>
                <KeyRound name='openai' className="ml-1" width={16} height={16} onClick={showKey} />
            </Tooltip>
            <Modal title={t('common.license.title')} open={open} showConfirm={true}
                showClose={false}
                onConfirm={onConfirm}
                confirmText={t('common.confirm')}
                onClose={() => {
                    setUserState({
                        isAuthenticated: true
                    });
                    setOpen(false);
                }}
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
                        <div className="p-1">
                            <Input placeholder='Input your Access Key' value={licenseKey} onChange={onValueChange} />
                            {
                                error && (
                                    <p className='p-1 text-red-500'>
                                        {error}
                                    </p>
                                )
                            }

                        </div>
                    )
                }

                <p className="px-1" dangerouslySetInnerHTML={{
                    __html: t('common.license.desc')
                }}>
                </p>
            </Modal>
        </>
    )
}
