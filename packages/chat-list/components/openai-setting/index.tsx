import React, { useEffect, useState } from 'react'
import Modal from 'chat-list/components/modal'
import Tooltip from '../tooltip';
import { Loader2 } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import userApi from '@api/user'
import { USER_SET_OPENAI_API_KEY } from 'chat-list/config/openai';
import Icon from '../icon';
import { useTranslation } from 'react-i18next';


export default function index() {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const [openKey, setOpenKey] = useState('');
    const [loading, setLoading] = useState(false);
    const onOpen = async () => {
        setOpen(true);
        await loadKey();
    }
    const onConfirm = async () => {
        await userApi.setUserProperty(USER_SET_OPENAI_API_KEY, openKey || '');
        setOpen(false);
    }

    const loadKey = async () => {
        setLoading(true);
        const openAIKey = await userApi.getUserProperty(USER_SET_OPENAI_API_KEY);
        setOpenKey(openAIKey);
        setLoading(false);
    }

    const onValueChange = (e: any) => {
        setOpenKey(e.target.value);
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
                        <div className="p-1">
                            <Input placeholder={t('common.openai_setting_placeholder', '')} value={openKey} onChange={onValueChange} />
                        </div>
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
