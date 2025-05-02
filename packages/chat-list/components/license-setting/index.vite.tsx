import React, { useContext, useEffect, useState } from 'react';
import { Input } from 'chat-list/components/ui/input';
import { getToken } from 'chat-list/local/local';
// import userApi from '@api/user'
import { UserContext } from 'chat-list/store/userContext';
import { useTranslation } from 'react-i18next';
import Button from '../button';

const memStore = {
    init: false
};

export default function LicenseSetting({ className = '' }: { className?: string }) {
    const { loading: authLoading, user, checkLicense, openLogin: open, setOpenLogin: setOpen, signOut } = useContext(UserContext);
    // const [open, setOpen] = useState(false);
    const [licenseKey, setLicenseKey] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const { t } = useTranslation('base');
    const onConfirm = async () => {
        try {
            setError('');
            await checkLicense(licenseKey);
            setOpen(false);
        } catch (e) {
            setError(e.message);
        }

    };


    const onValueChange = (e: any) => {
        setLicenseKey(e.target.value);
    };

    const checkKey = async () => {
        const token = await getToken();
        if (!token) {
            setOpen(true);
            if (memStore.init) {
                return;
            }
            memStore.init = true;
            // appendMsg(buildChatMessage(<CardLicense />, 'card', 'assistant'))
        }
    };

    useEffect(() => {
        if (!authLoading) {
            checkKey();
        }
    }, [authLoading]);


    return (

        <div>
            <div className="p-1">
                <Input placeholder={t('common.license.input_placeholder')} value={licenseKey} onChange={onValueChange} />
                {
                    error && (
                        <p className='p-1 text-red-500'>
                            {error}
                        </p>
                    )
                }

            </div>
            <div>
                <Button
                    variant={"outline"}
                    disabled={loading}
                    className=" rounded-sm sm:w-full"
                    onClick={onConfirm}
                >
                    <span>{t('common.login_with_license_key')}</span>
                </Button>
            </div>
            <p className="px-1 text-sm" dangerouslySetInnerHTML={{
                __html: t('common.license.desc')
            }}>
            </p>
        </div>

    );
}
