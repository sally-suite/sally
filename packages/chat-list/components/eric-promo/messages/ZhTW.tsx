import React from 'react';
import type { EricPromoMessageProps } from './types';
import InviteEarn from 'chat-list/components/invite-earn'

export default function ZhTW({ email, lang, onUpgrade }: EricPromoMessageProps) {
    return (
        <>
            <p>
                您好 <b>{email},</b>
            </p>
            <p>
                您目前的版本已過期，別錯過限時升級優惠 — 解鎖更多功能、更多模型，享受更高自由度 🎉！
            </p>
            <ul>
                <li>
                    <b>Flex 套餐</b> — 僅 <b>$10/年</b>。連接您自己的模型，全面使用所有進階功能，享受完全靈活性。
                </li>
                <li>
                    <b>Lite 套餐</b> — 僅 <b>$4/月（年付）</b>。使用多種模型，獲得最佳性價比。
                </li>
                <li>
                    <b>離線版本</b> — 一次性支付 <b>$20/用戶</b>。在您自己的網路上安全運行 — 適合團隊與企業使用。
                </li>
            </ul>
            <p className="button-group">
                <button className="upgrade-button" onClick={onUpgrade}>
                    立即升級
                </button>
                <button className="purchased-button" onClick={() => window.location.reload()}>
                    已購買
                </button>
                <InviteEarn trigger={(
                    <div className='invite-earn-trigger cursor-pointer my-2 underline underline-offset-2'>
                        🎁 邀請好友註冊送試用天數
                    </div>
                )} />
            </p>
            <p>
                隨時聯繫我們：
            </p>
            <ul>
                <li>Whatsapp: <a target='_blank' rel="noreferrer" href="https://wa.me/8619066504137">https://wa.me/8619066504137</a>
                </li>
                <li>Discord: <a target='_blank' rel="noreferrer"
                    href="https://discord.gg/txPgpZmv36">https://discord.gg/txPgpZmv36</a></li>
                <li>Email: <a target='_blank' rel="noreferrer" href="mailto:sally-suite@hotmail.com">sally-suite@hotmail.com</a>
                </li>
            </ul>
        </>
    );
}
