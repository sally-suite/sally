import React from 'react';
import type { EricPromoMessageProps } from './types';
import InviteEarn from 'chat-list/components/invite-earn'
export default function ZhCN({ email, lang }: EricPromoMessageProps) {
    const onUpgrade = () => {
        const url = `https://sallybot.cn/pricing`
        if ((window as any).wps != null) {
            (window as any).wps.OAAssist.ShellExecute(url);
        } else {
            document.getElementById('sally-link-cn')?.click();
            // window.open(url, '_blank');
        }
    }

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
                    <b>自助 套餐</b> — 仅 <b>￥49.9/年</b>。可连接你自己的模型，享受完全灵活性与所有高级功能的全部访问权限。
                </li>
                <li>
                    <b>标准 套餐</b> — 仅 <b>￥149.9/年（年付）</b>。访问多种模型，享受最高性价比。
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
                <li>微信: sally-suite</li>
                <li>Email: <a target='_blank' rel="noreferrer" href="mailto:sally-suite@hotmail.com">sally-suite@hotmail.com</a></li>
            </ul>
            <a target="_blank" id="sally-link-cn" className="" rel="noreferrer" href={`https://sallybot.cn/pricing`}>
            </a>
        </>
    );
}
