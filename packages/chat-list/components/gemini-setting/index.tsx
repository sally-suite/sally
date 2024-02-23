import React, { useEffect, useState } from 'react'
import Modal from 'chat-list/components/modal'
import Tooltip from '../tooltip';
import { Loader2, Sparkles } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import userApi from '@api/user'
import { useTranslation } from 'react-i18next';

import { USER_SET_GEMINI_API_KEY } from 'chat-list/config/openai';

export interface GeminiProps {
    children: React.ReactNode;
}

export default function index(props: GeminiProps) {
    const { children } = props;
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const [openKey, setOpenKey] = useState('');
    const [loading, setLoading] = useState(false);
    const onOpen = async () => {
        setOpen(true);
        await loadKey();
    }
    const onConfirm = async () => {
        await userApi.setUserProperty(USER_SET_GEMINI_API_KEY, openKey || '');
        setOpen(false);
    }

    const loadKey = async () => {
        setLoading(true);
        const openAIKey = await userApi.getUserProperty(USER_SET_GEMINI_API_KEY);
        setOpenKey(openAIKey);
        setLoading(false);
    }

    const onValueChange = (e: any) => {
        setOpenKey(e.target.value);
    }

    return (
        <>
            <Tooltip tip={t('common.set_gemini_key', 'Set Gemini API Key')} className='flex flex-row items-center' onClick={onOpen} >
                <Sparkles width={16} height={16} className="ml-1" />
                {
                    children && (
                        <span className='ml-1'>
                            {children}
                        </span>
                    )
                }

            </Tooltip>
            <Modal title='Set Gemini API Key' open={open} showConfirm={true}
                showClose={false}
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
                            <Input placeholder='Input your Gemini API Key' value={openKey} onChange={onValueChange} />
                        </div>
                    )
                }

                <p className="px-1">
                    You can get the Gemini API Key at this link {" "}
                    <a
                        className=" text-blue-700"
                        target="_blank"
                        href="https://makersuite.google.com/" rel="noreferrer"
                    >
                        Gemini AI
                    </a>.
                </p>
            </Modal>
        </>
    )
}
