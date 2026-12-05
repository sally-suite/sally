import React, { useEffect, useState } from 'react';
import { Gift, Copy, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "chat-list/components/ui/dialog";
import { Button } from "chat-list/components/ui/button";
import useUserState from 'chat-list/hook/useUserState';
import { copyByClipboard } from 'chat-list/utils';
import { useToast } from 'chat-list/components/ui/use-toast';
import { Badge } from 'chat-list/components/ui/badge';
import Tooltip from 'chat-list/components/tooltip';
import userApi from '@api/user'
import useLocalStore from 'chat-list/hook/useLocalStore';
import { getWebsiteLang } from 'chat-list/locales/i18n';
import { SHEET_CHAT_SITE } from 'chat-list/config/site';

interface InviteEarnProps {
    trigger?: React.ReactNode;
}

export default function InviteEarn({ trigger }: InviteEarnProps) {
    const { t, i18n } = useTranslation('base');
    const { user } = useUserState();
    const { toast } = useToast();
    const [copied, setCopied] = useState(false);
    const { value, setValue } = useLocalStore(`invite-code_${user.email}`)


    const local = getWebsiteLang();
    const baseUrl = `https://sallybot.cn/`
    const inviteLink = `${baseUrl}?ref=${value}`;

    const handleCopy = async () => {
        try {
            await copyByClipboard(inviteLink);
            setCopied(true);
            toast({
                description: t('invite.copy_success', 'Link copied to clipboard'),
            });
            setTimeout(() => setCopied(false), 2000);
        } catch (err) {
            console.error('Failed to copy link', err);
        }
    };


    const init = async () => {
        const code = await userApi.getInviteCode();
        setValue(code)
    }

    useEffect(() => {
        if (!user || !user.isAuthenticated) {
            return;
        }
        if (value) {
            return;
        }
        init();

    }, [user.isAuthenticated, value])

    if (!user || !user.isAuthenticated) {
        return null;
    }

    return (
        <Dialog>
            <DialogTrigger asChild>
                <div>
                    {
                        !!trigger && trigger
                    }
                    {
                        !trigger && (
                            <div className="cursor-pointer hover:text-primary transition-all active:scale-90 group">
                                <Tooltip tip={t('invite.title', 'Invite & Earn')}>
                            <div className="p-1 rounded-full hover:bg-orange-50 dark:hover:bg-orange-950/30">
                                <Gift className="w-4 h-4 text-orange-500 group-hover:scale-110 transition-transform" />
                                    </div>
                                </Tooltip>
                            </div>
                        )
                    }
                </div>
            </DialogTrigger>
            <DialogContent className="bg-gradient-to-b from-white to-orange-50 dark:from-gray-900 dark:to-orange-950/20 border-none shadow-2xl dark:shadow-orange-950/30">
                <DialogHeader className="pt-4">
                    {/* <div className="flex justify-center mb-6 relative">
                        <div className="absolute inset-0 bg-orange-200 blur-3xl opacity-20 rounded-full animate-pulse"></div>
                        <div className="p-4 bg-white rounded-3xl shadow-lg ring-1 ring-orange-100 relative">
                            <Gift className="w-12 h-12 text-orange-500 animate-bounce" />
                        </div>
                    </div> */}
                    <DialogTitle className="text-3xl font-extrabold text-center bg-gradient-to-r from-orange-600 to-amber-600 bg-clip-text text-transparent">
                        {t('invite.title', '邀请有礼')}
                    </DialogTitle>
                </DialogHeader>
                <div className="space-y-2 py-2">
                    <p className="text-center text-gray-600 dark:text-foreground font-medium">
                        {t('invite.desc', '分享您的专属链接，立即获得奖励！')}
                    </p>

                    <div className="flex flex-col space-y-2">
                        <div className="group flex items-center gap-4 p-2 bg-white/60 dark:bg-secondary/60 backdrop-blur-sm rounded-2xl border border-white dark:border-gray-700 shadow-sm hover:border-orange-200 dark:hover:border-orange-600 hover:shadow-md dark:hover:shadow-orange-950/20 transition-all duration-300">
                            <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-orange-100 dark:bg-orange-900/50 text-orange-600 dark:text-orange-300 font-bold text-sm shrink-0 group-hover:rotate-6 transition-transform">
                                +7d
                            </div>
                            <div className="text-[15px] text-gray-700 dark:text-gray-200 leading-relaxed" dangerouslySetInnerHTML={{ __html: t('invite.reward_register') }} />
                        </div>
                        <div className="group flex items-center gap-4 p-2 bg-white/60 dark:bg-secondary/60 backdrop-blur-sm rounded-2xl border border-white dark:border-gray-700 shadow-sm hover:border-orange-200 dark:hover:border-orange-600 hover:shadow-md dark:hover:shadow-orange-950/20 transition-all duration-300">
                            <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-600 dark:text-amber-300 font-bold text-sm shrink-0 group-hover:-rotate-6 transition-transform">
                                +1m
                            </div>
                            <div className="text-[15px] text-gray-700 dark:text-gray-200 leading-relaxed" dangerouslySetInnerHTML={{ __html: t('invite.reward_subscribe') }} />
                        </div>
                    </div>

                    <div className="space-y-3 pt-2">
                        <div className="flex items-center justify-between px-1">
                            <label className="text-[13px] font-bold text-gray-500 dark:text-muted-foreground">
                                {t('invite.link_label', '您的专属邀请链接')}
                            </label>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-3">
                            <div className="relative flex-1 group overflow-hidden">
                                <div
                                    className="w-full px-4 py-2 bg-white/80 dark:bg-secondary/80 border border-gray-100 dark:border-gray-700 rounded-2xl text-sm text-gray-600 dark:text-foreground focus:outline-none focus:ring-2 focus:ring-orange-500/20 shadow-inner group-hover:border-orange-200 dark:group-hover:border-orange-600 transition-colors whitespace-nowrap text-ellipsis overflow-hidden"
                                >
                                    {inviteLink}
                                </div>
                                <div className="absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-white/80 dark:from-gray-800/80 to-transparent rounded-r-2xl pointer-events-none" />
                            </div>
                            <Button
                                size='default'
                                onClick={handleCopy}
                                className="bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white rounded-2xl h-auto py-2 px-6 font-bold shadow-lg shadow-orange-500/20 dark:shadow-orange-500/40 transition-all active:scale-95 flex items-center justify-center min-w-[120px]"
                            >
                                {copied ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
                                <span className="ml-2">{t('invite.copy_link', '复制链接')}</span>
                            </Button>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
