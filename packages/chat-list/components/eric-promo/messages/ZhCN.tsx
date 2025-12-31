import React from 'react';
import type { EricPromoMessageProps } from './types';
import InviteEarn from 'chat-list/components/invite-earn'
export default function ZhCN({ email, lang, onUpgrade }: EricPromoMessageProps) {
    return (
        <>
            <p>
                您好 <b>{email},</b>
            </p>
            <p>
                你当前的版本已过期，不要错过限时升级优惠 — 解锁更多功能、更多模型🎉！
            </p>
            <ul>
                <li>
                    <b>Flex 套餐</b> — 仅 <b>$10/年</b>。可连接你自己的模型，享受完全灵活性与所有高级功能的全部访问权限。
                </li>
                <li>
                    <b>Lite 套餐</b> — 仅 <b>$4/月（年付）</b>。访问多种模型，享受最高性价比。
                </li>
                <li>
                    <b>离线版</b> — 一次性付费 <b>$20/用户</b>。在你自己的网络上安全运行，适合团队与企业。
                </li>
            </ul>
            <p className="button-group">
                <button className="upgrade-button" onClick={onUpgrade}>
                    立即升级
                </button>
                <button className="purchased-button" onClick={() => window.location.reload()}>
                    已购买
                </button>
                <InviteEarn trigger={(
                    <div className='invite-earn-trigger cursor-pointer my-2 underline underline-offset-2'>
                        🎁 邀请好友注册送试用天数
                    </div>
                )} />
            </p>
            <p>
                随时与我们联系：
            </p>
            <ul>
                <li>Whatsapp: <a target='_blank' rel="noreferrer" href="https://wa.me/8619066504137">https://wa.me/8619066504137</a>
                </li>
                <li>Discord: <a target='_blank' rel="noreferrer"
                    href="https://discord.gg/txPgpZmv36">https://discord.gg/txPgpZmv36</a></li>
                <li>Email: <a target='_blank' rel="noreferrer" href="mailto:sally-suite@hotmail.com">sally-suite@hotmail.com</a></li>
            </ul>
        </>
    );
}
