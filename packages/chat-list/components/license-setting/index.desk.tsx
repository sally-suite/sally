import React, { useContext, useEffect, useState } from 'react';
import Tooltip from '../tooltip';
import { Loader2, KeyRound, X } from 'lucide-react';
import { Input } from 'chat-list/components/ui/input';
import { getToken } from 'chat-list/local/local';
import { openUrl } from 'chat-list/utils/common';
import { UserContext } from 'chat-list/store/userContext';
import { useTranslation } from 'react-i18next';
import Button from '../button';
import LanguageSwitch from '../language-switch';
import {
    Dialog,
    DialogContent,
    DialogTitle,
    DialogDescription,
} from "chat-list/components/ui/dialog";

const memStore = {
    init: false
};

export default function LicenseSetting() {
    const { user, loading: authLoading, checkLicense, openLogin: open, setOpenLogin: setOpen, signOut } = useContext(UserContext);
    const [licenseKey, setLicenseKey] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const { t, i18n } = useTranslation('base');

    const onConfirm = async () => {
        try {
            setError('');
            setLoading(true);
            await checkLicense(licenseKey);
            setOpen(false);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setLoading(false);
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
        }
    };

    useEffect(() => {
        if (!authLoading) {
            checkKey();
        }
    }, [authLoading]);

    const lang = i18n.resolvedLanguage;
    const isZh = lang?.startsWith('zh');

    if (user?.isAuthenticated) {
        return (
            <div className='text-xs rounded-full border py-[2px] px-2 cursor-pointer'>
                {user?.version?.toUpperCase()}
            </div>
        );
    }

    return (
        <>
            <Tooltip tip={t('common.login')}>
                <div
                    className='block text-xs mr-2 rounded-md border px-3 py-1 cursor-pointer whitespace-nowrap text-gray-500 hover:text-gray-900 hover:bg-gray-150 transition-colors'
                    onClick={showSignIn}
                >
                    {t('license.activate')}
                </div>
            </Tooltip>

            <Dialog open={open} onOpenChange={(open) => { if (!open) setOpen(false); }}>
                <DialogContent className="sm:max-w-[440px] p-0 gap-0 overflow-hidden" hideHeaderClose>
                    {/* Header with language switch */}
                    <div className="relative flex items-center justify-center px-6 py-5 border-b border-gray-100">
                        <div className="absolute right-4 top-4 flex items-center">
                            <span className="text-xs text-gray-400">{t('common.change_language')}</span>
                            <LanguageSwitch />
                            <button
                                onClick={() => setOpen(false)}
                                className=" rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none ml-2"
                            >
                                <X className="h-4 w-4" />
                                <span className="sr-only">Close</span>
                            </button>
                        </div>
                        <div className="flex flex-col items-center gap-2">
                            <div className="flex items-center justify-center w-12 h-12 rounded-full bg-primary/10">
                                <KeyRound className="w-6 h-6 text-primary" />
                            </div>
                            <DialogTitle className="text-lg font-semibold text-gray-900">
                                {t('license.activate')}
                            </DialogTitle>
                        </div>
                    </div>

                    {/* Body */}
                    <div className="px-6 py-5 space-y-4">
                        {loading && (
                            <div className='flex flex-row justify-center py-8'>
                                <Loader2 className="animate-spin" width={24} height={24} />
                            </div>
                        )}

                        {!loading && (
                            <>
                                <div className="text-center space-y-2">
                                    <p className="text-base font-medium text-gray-800">
                                        {t('license.expiredMessage')}
                                    </p>
                                    <DialogDescription className="text-sm text-gray-500" dangerouslySetInnerHTML={{ __html: t('license.expiredDescription') }} />
                                </div>

                                <div className="space-y-2">
                                    <Input
                                        placeholder={t('license.inputPlaceholder')}
                                        value={licenseKey}
                                        onChange={onValueChange}
                                        className="w-full h-10 text-sm"
                                        onKeyDown={(e) => { if (e.key === 'Enter') onConfirm(); }}
                                    />
                                    {error && (
                                        <p className='text-red-500 text-xs'>
                                            {error}
                                        </p>
                                    )}
                                </div>
                            </>
                        )}

                        {/* Action buttons */}
                        <div className="flex flex-col sm:flex-row gap-2">
                            <Button
                                variant="default"
                                disabled={loading}
                                className="flex-1 h-10 rounded-lg text-sm font-medium"
                                onClick={onConfirm}
                            >
                                {t('license.activateNow')}
                            </Button>
                            <Button
                                variant="outline"
                                disabled={loading}
                                className="flex-1 h-10 rounded-lg text-sm font-medium"
                                onClick={() => setOpen(false)}
                            >
                                {t('license.remindLater')}
                            </Button>
                        </div>

                        {/* Footer note */}
                        <p className="text-xs text-gray-400 text-center leading-relaxed">
                            {t('license.footerNote')}
                        </p>

                        {/* Registration link */}
                        {/* <div className="text-xs text-center text-gray-400">
                            <span dangerouslySetInnerHTML={{ __html: t('common.license.desc') }} />
                        </div> */}

                        {/* Contact info */}
                        <div className="border-t border-gray-100 pt-3 mt-3">
                            <p className="text-xs text-gray-400 text-center mb-1.5">
                                {isZh ? '联系我们' : 'Contact us'}
                            </p>
                            <div className="flex items-center justify-center gap-3 text-xs text-gray-500">
                                <a href="mailto:sally-suite@hotmail.com" className="hover:text-primary transition-colors">
                                    📧 sally-suite@hotmail.com
                                </a>
                                {isZh ? (
                                    <span className="flex items-center gap-1">
                                        💬 微信: sally-suite
                                    </span>
                                ) : (
                                    <button onClick={() => openUrl('https://wa.me/19066504137')} className="hover:text-primary transition-colors cursor-pointer">
                                        💬 WhatsApp: 19066504137
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
}