"use client"

import { useEffect, useState } from "react"
import { Button } from "chat-list/components/ui/button"
import { Calendar, ChevronRight, CreditCard, HelpCircle, LogOut, RefreshCw, X } from "lucide-react"
import React from "react"
import Modal from "chat-list/components/modal"
import useUserState from "chat-list/hook/useUserState"
import { useTranslation } from "react-i18next"
import { formatNumber } from "chat-list/utils"
import DotLoader from "../dot-loader"
import Tooltip from "../tooltip"
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "chat-list/components/ui/dialog";
import { Badge } from "../ui/badge"
import { SHEET_CHAT_SITE } from "chat-list/config/site"
interface VersionPopupCardProps {
    title: string;
    open: boolean;
    onClose: () => void;
}

export default function VersionPopupCard({ title, open, onClose }: VersionPopupCardProps) {
    const [isRefreshing, setIsRefreshing] = useState(false)
    const { t, i18n } = useTranslation('base');
    const [loading, setLoading] = useState(false)
    const { user, checkUserState, monthlyQuota, updateMonthlyQuota, signOut } = useUserState();

    let local = i18n.resolvedLanguage;
    if (local == 'en-US') {
        local = 'en'
    }

    const handleRefresh = async () => {
        setIsRefreshing(true)
        await checkUserState()
        setIsRefreshing(false)
    }

    const handleLogout = async () => {
        // 处理退出登录逻辑
        // console.log("用户退出登录")
        await signOut()
        onClose()
    }

    const openPricing = (e: React.MouseEvent<HTMLAnchorElement, MouseEvent>) => {
        if ((window as any).wps != null) {
            e.preventDefault();
            const url = `https://www.sally.bot/${local}/pricing`;
            (window as any).wps.OAAssist.ShellExecute(url);
        }
    }
    const onOpenChange = (open: boolean) => {
        if (!open) {
            onClose?.();
        }
    };

    const init = async () => {
        setLoading(true)
        await updateMonthlyQuota();
        setLoading(false)
    }

    useEffect(() => {
        init();
    }, [open])

    if (!monthlyQuota) {
        return null
    }




    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            {/* <Modal open={open} title={user.version.toUpperCase()} onClose={onClose} showClose={false} showConfirm={false} > */}
            {/* 积分信息 */}

            <DialogContent className="p-4 w-11/12 md:w-1/2  rounded-md" >

                <DialogHeader>
                    <div className="flex items-center gap-3">
                        <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-primary/10">
                            <CreditCard className="w-4 h-4 text-primary" />
                        </div>
                        <Badge variant="secondary" className="font-semibold text-sm px-3 py-1">
                            {title || user?.version.toUpperCase()}
                        </Badge>
                    </div>
                </DialogHeader>

                <div className="space-y-4">
                    <div className="text-center">
                        <div className="text-2xl font-bold text-primary">
                            {loading && (
                                <div className="h-8 flex justify-center items-center">
                                    <DotLoader width={4} />
                                </div>
                            )}
                            {/* {!loading && formatNumber(monthlyQuota?.remaining, i18n.resolvedLanguage)} */}
                            {
                                !loading && new Intl.NumberFormat(i18n.resolvedLanguage).format(monthlyQuota?.remaining)
                            }
                        </div>
                        <div className="flex flex-col text-sm text-muted-foreground">
                            <div className="text-gray-600 text-sm">
                                {t('common.remaining_credits', 'Remaining Credits')}
                            </div>
                            <div className="flex flex-row items-center justify-center text-gray-500 text-xs mt-1">
                                <Calendar className="h-4 w-4 mr-1" />
                                <span>
                                    {t('common.expires_on', 'Expires On')}:{new Date(monthlyQuota.exp * 1000).toLocaleDateString()}
                                </span>
                            </div>
                        </div>
                    </div>
                    <hr className="my-4" />
                    {/* 积分使用进度条 */}
                    <div className="space-y-2">
                        <div className="flex justify-between text-sm">
                            <div className="flex flex-row items-center">
                                <span>
                                    {t('common.used', 'Used')}
                                </span>
                                <Tooltip
                                    align='center'
                                    className='shrink-0 mx-1'
                                    tip={(
                                        <p className='w-60 text-sm'>
                                            {t('common.used_tip', 'Sending a message will consume credits. Check the model list for the exact amount.')}
                                        </p>
                                    )}>
                                    <HelpCircle className='text-gray-500 cursor-pointer' height={16} width={16} />
                                </Tooltip>
                                {" : "}
                                {loading && (
                                    <DotLoader width={4} />
                                )}
                                {/* {!loading && formatNumber(monthlyQuota?.used, i18n.resolvedLanguage)} */}
                                {
                                    !loading && new Intl.NumberFormat(i18n.resolvedLanguage).format(monthlyQuota?.used)
                                }
                            </div>
                            <div className="flex flex-row items-center space-x-1">
                                <span>
                                    {t('common.total', 'Total')}:
                                </span>
                                {loading && (
                                    <DotLoader width={4} />
                                )}
                                {/* {!loading && formatNumber(monthlyQuota?.quota, i18n.resolvedLanguage)} */}
                                {
                                    !loading && new Intl.NumberFormat(i18n.resolvedLanguage).format(monthlyQuota?.quota)
                                }
                            </div>
                        </div>
                        <div className="w-full bg-muted rounded-full h-2">
                            <div
                                className="bg-primary h-2 rounded-full transition-all duration-300"
                                style={{ width: `${monthlyQuota?.progress * 100}%` }}
                            />
                        </div>
                        <div className="text-xs text-muted-foreground text-center">
                            {t('common.usage_rate', 'Usage Rate')} {(monthlyQuota?.progress * 100).toFixed(4)}%
                        </div>
                    </div>
                </div>
                <hr className="my-2" />
                {/* 套餐信息 */}
                <div className="flex  items-center justify-center group">
                    <a className='link text-sm flex flex-row items-center' target='_blank' rel="noreferrer" onClick={openPricing} href={`${SHEET_CHAT_SITE}/pricing`} >
                        {
                            t('common.plans_pricing', 'Plans & Pricing')
                        }
                        <ChevronRight className="h-4 w-4 ml-1 group-hover:translate-x-1 transition-transform duration-300" />
                    </a>
                </div>
                {/* 操作按钮 */}
                <div className="space-y-3">
                    <Button onClick={handleRefresh} disabled={isRefreshing} className="w-full bg-transparent" variant="outline">
                        <RefreshCw className={`h-4 w-4 mr-2 ${isRefreshing ? "animate-spin" : ""}`} />
                        {t('common.refresh_version', 'Refresh Version')}
                    </Button>

                    {/* <Button
                        onClick={handleLogout}
                        className="w-full"
                        variant="secondary"
                    >
                        <LogOut className="h-4 w-4 mr-2" />
                        {t('common.sign_out', 'Sign out')}
                    </Button> */}
                    <Button
                        onClick={handleLogout}
                        variant="ghost"
                        className="w-full justify-center gap-2 text-muted-foreground hover:text-destructive hover:bg-destructive/5 cursor-pointer"
                    >
                        <LogOut className="w-4 h-4" />
                        <span>
                            {t('common.sign_out', 'Sign out')}
                        </span>
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}
