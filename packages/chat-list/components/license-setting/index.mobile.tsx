import React, { useEffect } from 'react';
import { LogOut, User } from 'lucide-react';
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

/**
 * Capacitor shell: footer account control only.
 *
 * Login always goes through AppGate + `login-panel/index.mobile.tsx` (full
 * screen). Never stack a Modal on top — mid-session re-auth flips
 * `isAuthenticated` so AppGate takes over.
 */
export default function LicenseSetting({ className = '' }: { className?: string }) {
    const {
        user,
        openLogin: open,
        setOpenLogin: setOpen,
        signOut,
        setUserState,
    } = useUserState();
    const { t } = useTranslation('base');

    useEffect(() => {
        if (!open) return;
        setOpen(false);
        if (user?.isAuthenticated) {
            setUserState({ isAuthenticated: false });
        }
    }, [open, setOpen, setUserState, user?.isAuthenticated]);

    const onSignOut = async () => {
        if (!getLastAccount()) {
            setLastAccount(user.email);
        }
        await signOut();
    };

    if (!user?.isAuthenticated) {
        return null;
    }

    const displayName = user.username || user.email?.split('@')[0] || '';

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button
                    type="button"
                    className={cn(
                        'flex h-8 max-w-[120px] items-center gap-1 rounded-lg border border-gray-200 px-2 text-xs text-gray-700 dark:border-border dark:text-foreground',
                        className,
                    )}
                    aria-label={t('common.signed_in', 'Signed in')}
                >
                    <User className="h-3.5 w-3.5 shrink-0 opacity-70" />
                    <span className="truncate">{displayName}</span>
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="end" className="w-44">
                {user.email ? (
                    <div className="px-2 py-1.5 text-[11px] text-muted-foreground truncate border-b border-border mb-1">
                        {user.email}
                    </div>
                ) : null}
                <DropdownMenuItem className="cursor-pointer" onSelect={() => onSignOut()}>
                    <LogOut width={14} height={14} className="mr-2" />
                    {t('common.sign_out', 'Sign out')}
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}