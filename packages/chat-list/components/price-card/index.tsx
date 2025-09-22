import useUserState from 'chat-list/hook/useUserState';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    HoverCard,
    HoverCardContent,
    HoverCardTrigger,
} from "chat-list/components/ui/hover-card";
import { cn } from 'chat-list/lib/utils';
import { formatNumber, formatNumberWithCommas } from 'chat-list/utils';
import useChatState from 'chat-list/hook/useChatState';
import { getLastAccount, setLastAccount } from 'chat-list/local/local';
// import { PointConfig } from 'chat-list/config/price';
import VersionPopupCard from 'chat-list/components/version-card'

const versions: any = {
    "lite": "Lite",
    "basic": "Basic",
    "standard": "Standard",
    "pro": "Pro",
    "trial": "Trial",
    "word": "Word",
    "powerpoint": "Powerpoint",
    "excel": "Excel",
    "chrome": "Chrome",
    "outook": "Outook",
    "flex": "Flex",
    'forever': 'Forever',
};

export default function PriceCard({ onSignOut }: { onSignOut: () => void }) {
    const { t } = useTranslation('base');
    const { user, loading: userInfoLoading, points, checkUserState, } = useUserState();
    const { platform } = useChatState();
    const [showPopup, setShowPopup] = useState(false)
    function renderPoint(realPoints: number) {
        // const points = realPoints > 0 ? realPoints : 5000 + realPoints;
        if (realPoints < 0) {
            return 0;
        }
        return realPoints;
    }
    const refresh = () => {
        checkUserState();
    }
    const signOut = () => {
        if (!getLastAccount()) {
            setLastAccount(user.email);
        }
        onSignOut();
    }
    if (!user.isAuthenticated) {
        return null;
    }

    if (user.type == 1 && versions[user.version]) {
        return (
            // <HoverCard >
            //     <HoverCardTrigger asChild>
            //         <div className='text-xs rounded-full border py-[2px] px-2 cursor-pointer'>
            //             {user.version.toUpperCase()}
            //         </div>
            //     </HoverCardTrigger>
            //     <HoverCardContent className="w-auto p-2 text-sm">
            //         <div className='flex flex-col space-y-2 text-sm text-center'>
            //             <a className='link' target='_blank' rel="noreferrer" href="https://www.sally.bot/pricing" >
            //                 {
            //                     t('common.plans_pricing', 'Plans & Pricing')
            //                 }
            //             </a>
            //             <div className='link cursor-pointer' onClick={refresh} >
            //                 {
            //                     t('common.refresh_version', 'Refresh Version')
            //                 }
            //             </div>
            //             {
            //                 (platform === 'wps' || platform === 'office' || platform == 'chrome' || process.env.NODE_ENV === "development") && (
            //                     <div className='link cursor-pointer' onClick={signOut} >
            //                         {
            //                             t('common.sign_out', 'Sign out')
            //                         }
            //                     </div>
            //                 )
            //             }
            //         </div>
            //     </HoverCardContent>
            // </HoverCard>
            <div>
                <div className='text-xs rounded-full border py-[2px] px-2 cursor-pointer' onClick={() => {
                    if (user.version == 'flex') {
                        return;
                    }
                    setShowPopup(true)
                }}>
                    {user.version.toUpperCase()}
                </div>
                <VersionPopupCard open={showPopup} onClose={() => setShowPopup(false)} />
            </div>

        );
    }

    return (
        <HoverCard >
            <HoverCardTrigger asChild>
                <div className={cn('block text-xs rounded-full border px-2 cursor-pointer', points <= 1000 ? 'border-red-500' : 'border-primary')} >
                    {formatNumber(renderPoint(points))}
                </div>
            </HoverCardTrigger>
            <HoverCardContent className="w-auto p-2 text-sm">
                {
                    points >= 1000 && (
                        <div className='text-sm'>
                            <div>
                                {t('common.remaining_credits', 'Remaining credits')} : {formatNumberWithCommas(points)}
                            </div>
                            {
                                (platform === 'office' || platform == 'chrome' || process.env.NODE_ENV === "development") && (
                                    <div className='link cursor-pointer w-full text-center' onClick={signOut} >
                                        {
                                            t('common.sign_out', 'Sign out')
                                        }
                                    </div>
                                )
                            }
                        </div>
                    )
                }
                {
                    points < 1000 && (
                        <>
                            <div className='flex flex-col space-y-2 text-sm text-center'>
                                <a className='link' target='_blank' rel="noreferrer" href="https://www.sally.bot/pricing" >
                                    {
                                        t('common.plans_pricing', 'Plans & Pricing')
                                    }
                                </a>
                                <a className='link' target='_blank' rel="noreferrer" href="https://www.sally.bot/earn-free-trial" >
                                    {
                                        t('common.earn_free_trial', 'Earn Free Trial')
                                    }
                                </a>
                                <div className='link cursor-pointer' onClick={refresh} >
                                    {
                                        t('common.refresh_version', 'Refresh Version')
                                    }
                                </div>
                                {
                                    (platform === 'wps' || platform === 'office' || platform == 'chrome' || process.env.NODE_ENV === "development") && (
                                        <div className='link cursor-pointer' onClick={signOut} >
                                            {
                                                t('common.sign_out', 'Sign out')
                                            }
                                        </div>
                                    )
                                }
                            </div>
                        </>
                    )
                }
            </HoverCardContent>
        </HoverCard>
    );
}
