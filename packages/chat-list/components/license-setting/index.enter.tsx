import React, { useState } from 'react';
import Modal from 'chat-list/components/modal';
import Tooltip from '../tooltip';
import { LogOut, ChevronUp } from 'lucide-react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from 'chat-list/components/ui/dropdown-menu';
import { getLastAccount, setLastAccount } from 'chat-list/local/local';
import useUserState from 'chat-list/hook/useUserState';
import { useTranslation } from 'react-i18next';
import { cn } from 'chat-list/lib/utils';
// Resolves to login-panel/index.enter.tsx in the enterprise build.
import LoginPanel, { AuthMode } from 'chat-list/components/login-panel';

/**
 * Enterprise / self-hosted build: bottom login button + login modal.
 *
 * The actual login/registration form lives in `login-panel`; this component
 * keeps only the trigger UI (sign-in button / signed-in dropdown) and hosts
 * the form inside a modal for the in-app login flow.
 *
 * NOTE: this file must be picked up by the enterprise build's webpack
 * `resolve.extensions` (e.g. ['.enter.tsx', '.enter.ts', ...]) so that
 * `import LicenseSetting from 'chat-list/components/license-setting'`
 * resolves to index.enter.tsx for the enterprise bundle.
 */
export default function LicenseSetting({ className = '' }: { className?: string }) {
    const { user, openLogin: open, setOpenLogin: setOpen, signOut } = useUserState();
    const [mode, setMode] = useState<AuthMode>('login');
    const { t } = useTranslation('base');

    const onSignOut = async () => {
        if (!getLastAccount()) {
            setLastAccount(user.email);
        }
        await signOut();
    };

    if (user?.isAuthenticated) {
        return (
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <div className='text-xs rounded-full border py-[2px] px-2 cursor-pointer select-none flex items-center gap-1'>
                        <span className='whitespace-nowrap'>{t('common.signed_in', '已登录')}</span>
                        <ChevronUp width={12} height={12} />
                    </div>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="top" align="end" className="w-32">
                    <DropdownMenuItem
                        className="cursor-pointer"
                        onSelect={() => onSignOut()}
                    >
                        <LogOut width={14} height={14} className="mr-2" />
                        {t('common.sign_out', '退出登录')}
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        )
    }

    return (
        <>
            <Tooltip tip={t('common.login')}>
                <div className={cn('block text-xs rounded-full border py-[2px] px-2 cursor-pointer whitespace-nowrap', className)} onClick={() => setOpen(true)}>
                    {t('common.login')}
                </div>
            </Tooltip>
            <Modal
                className='w-[92vw] max-w-[920px] md:w-[92vw] gap-0 overflow-hidden rounded-[24px] border-white/90 p-0 shadow-[0_28px_80px_rgba(82,91,169,0.18)] sm:rounded-[24px]'
                title={(
                    <span className="sr-only">
                        {mode === 'login' ? t('common.enter.login') : t('common.enter.register')}
                    </span>
                )}
                open={open}
                showConfirm={false}
                showClose={false}
                onClose={() => {
                    setOpen(false);
                }}
            >
                <LoginPanel
                    compact
                    onModeChange={setMode}
                    onSuccess={() => setOpen(false)}
                />
            </Modal>
        </>
    );
}