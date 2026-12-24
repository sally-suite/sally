import React from 'react';
import type { EricPromoMessageProps } from './types';
import InviteEarn from 'chat-list/components/invite-earn'

export default function Ko({ email, lang, onUpgrade }: EricPromoMessageProps) {
    return (
        <>
            <p>
                안녕하세요 <b>{email},</b>
            </p>
            <p>
                현재 버전이 만료되었습니다. 한정 기간 업그레이드 혜택을 놓치지 마세요 — 더 많은 기능, 더 많은 모델, 더 큰 자유를 누리세요 🎉!
            </p>
            <ul>
                <li>
                    <b>Flex 플랜</b> — 연간 <b>$10</b>만으로, 자신만의 모델을 연결하고 모든 고급 기능에 완전히 접근할 수 있습니다.
                </li>
                <li>
                    <b>Lite 플랜</b> — 연간 기준 월 <b>$4</b>. 다양한 모델에 접근하며 최고의 가성비를 제공합니다.
                </li>
                <li>
                    <b>오프라인 버전</b> — 사용자당 일회성 결제 <b>$20</b>. 자체 네트워크에서 안전하게 실행 가능 — 팀 및 기업에 적합합니다.
                </li>
            </ul>
            <p className="button-group">
                <button className="upgrade-button" onClick={onUpgrade}>
                    지금 업그레이드
                </button>
                <button className="purchased-button" onClick={() => window.location.reload()}>
                    이미 구매됨
                </button>
                <InviteEarn trigger={(
                    <div className='invite-earn-trigger cursor-pointer my-2 underline underline-offset-2'>
                        🎁 친구를 초대하여 무료 체험일 수 획득
                    </div>
                )} />
            </p>
            <p>
                언제든지 연락주세요:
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
