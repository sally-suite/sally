import React, { useContext, useEffect, useState } from 'react';
import Modal from 'chat-list/components/modal';
import Tooltip from '../tooltip';
import { Loader2 } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import { getToken } from 'chat-list/local/local';
// import userApi from '@api/user'
import { UserContext } from 'chat-list/store/userContext';
import { useTranslation } from 'react-i18next';
import Button from '../button';

const memStore = {
    init: false
};

export default function LicenseSetting() {
    const { user, loading: authLoading, checkLicense, openLogin: open, setOpenLogin: setOpen, signOut } = useContext(UserContext);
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

    const showSignIn = () => {
        setOpen(true);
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

    if (user?.isAuthenticated) {
        return (
            <div className='text-xs rounded-full border py-[2px] px-2 cursor-pointer'>
                {user.version.toUpperCase()}
            </div>
        );
    }

    return (
        <>
            <Tooltip tip={t('common.login')}>
                {/* <KeyRound name='openai' className="ml-1" width={16} height={16} onClick={showSignIn} /> */}
                <div className='block text-xs mr-2 rounded-full border px-2 cursor-pointer whitespace-nowrap' onClick={showSignIn}>
                    激活
                </div>
            </Tooltip>
            <Modal
                title="版本已过期"
                open={open}
                showConfirm={false}
                showClose={false}
                onConfirm={onConfirm}
                confirmText="确定"
                onClose={() => {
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
                        <div className="p-3 text-center">
                            <p className="text-lg font-semibold text-red-500 mb-2">
                                您当前使用的版本已过期
                            </p>
                            <p className="text-gray-600 mb-3">
                                请更新至最新版本以继续使用全部功能。<br />
                                如果您已购买新版本，请输入激活码进行续期。
                            </p>

                            <Input
                                placeholder="请输入激活码"
                                value={licenseKey}
                                onChange={onValueChange}
                                className="mb-2"
                            />
                            {
                                error && (
                                    <p className='p-1 text-red-500 text-sm'>
                                        {error}
                                    </p>
                                )
                            }
                        </div>
                    )
                }

                <div className="mt-4 flex justify-center gap-2">
                    <Button
                        variant="outline"
                        disabled={loading}
                        className="rounded-sm sm:w-auto"
                        onClick={onConfirm}
                    >
                        立即激活
                    </Button>
                    <Button
                        variant="secondary"
                        disabled={loading}
                        className="rounded-sm sm:w-auto"
                        onClick={() => setOpen(false)}
                    >
                        稍后提醒
                    </Button>
                </div>

                <p className="px-1 text-sm mt-4 text-gray-500">
                    激活码输入后将自动验证并续期，确保功能可继续使用。
                </p>
            </Modal>
        </>
    );
}
