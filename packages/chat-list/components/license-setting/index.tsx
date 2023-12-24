import React, { useEffect, useState } from 'react'
import Modal from 'chat-list/components/modal'
import Tooltip from '../tooltip';
import { Loader2, KeyRound } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import { getLicenseConfig, setLicenseConfig, setToken } from 'chat-list/local/local';
// import userApi from '@api/user'
import userApi from '@api/user';
export default function LicenseSetting() {
    const [open, setOpen] = useState(false);
    const [licenseKey, setLicenseKey] = useState('');
    const [loading, setLoading] = useState(false);
    const onOpen = async () => {
        setOpen(true);
        await loadKey();
    }
    const onConfirm = async () => {
        const token = await userApi.login(licenseKey);
        console.log(token)
        setToken(token);
        await setLicenseConfig(licenseKey || '')
        setOpen(false);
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

    return (
        <>
            <Tooltip tip='Set License'>
                <KeyRound name='openai' className="ml-1" width={16} height={16} onClick={onOpen} />
            </Tooltip>
            <Modal title='Set License' open={open} showConfirm={true}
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
                            <Input placeholder='Input your License' value={licenseKey} onChange={onValueChange} />
                        </div>
                    )
                }

                <p className="px-1">
                    If you don&apos;t have a license, you can purchase one on our website. Thanks a bunch! 🚀  <br />
                    <a
                        className=" text-blue-700"
                        target="_blank"
                        href="https://www.sheet-chat.site/#pricing" rel="noreferrer"
                    >
                        Plans & Pricing
                    </a>.
                </p>
            </Modal>
        </>
    )
}
