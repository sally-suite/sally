import React, { useEffect, useState } from 'react'
import Modal from 'chat-list/components/modal'
import Tooltip from '../tooltip';
import { Loader2, Settings } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import sheetApi from '@api/sheet'
import { OPENAI_API_KEY } from 'chat-list/config/openai';
import Loading from '../loading';
export default function index() {
    const [open, setOpen] = useState(false);
    const [openKey, setOpenKey] = useState('');
    const [loading, setLoading] = useState(false);
    const onOpen = async () => {
        setLoading(true);
        await loadKey();
        setOpen(true);
        setLoading(false);
    }
    const onConfirm = async () => {
        await sheetApi.setUserProperty(OPENAI_API_KEY, openKey || '');
        setOpen(false);
    }

    const loadKey = async () => {
        const openAIKey = await sheetApi.getUserProperty(OPENAI_API_KEY);
        setOpenKey(openAIKey);
    }

    const onValueChange = (e: any) => {
        setOpenKey(e.target.value);
    }

    return (
        <>
            <Tooltip tip='Set OpenAI Key'>
                {
                    loading && (
                        <Loader2 className="ml-1 rotate" width={16} height={16} />
                    )
                }
                {
                    !loading && (
                        <Settings className="ml-1" width={16} height={16} onClick={onOpen} />
                    )
                }
            </Tooltip>
            <Modal title='Set OpenAI Key' open={open} showConfirm={true}
                showClose={false}
                onConfirm={onConfirm}
                onClose={() => setOpen(false)}
            >

                <div className="p-1">
                    <Input placeholder='Input your OpenAI Key' value={openKey} onChange={onValueChange} />
                </div>
                <p className="px-1">
                    You can get the OpenAI Key at this link
                    <a
                        className=" text-blue-700"
                        target="_blank"
                        href="https://platform.openai.com/account/api-keys" rel="noreferrer"
                    >
                        Open AI
                    </a>.
                </p>
                <p>
                    <b>Notes:</b> After setting up, please reopen the Add-on for the configuration to take effect.
                </p>
            </Modal>
        </>
    )
}
