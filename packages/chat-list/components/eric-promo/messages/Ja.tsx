import React from 'react';
import type { EricPromoMessageProps } from './types';
import InviteEarn from 'chat-list/components/invite-earn'

export default function Ja({ email, lang, onUpgrade }: EricPromoMessageProps) {
    return (
        <>
            <p>
                こんにちは <b>{email} さん,</b>
            </p>
            <p>
                現在のバージョンは有効期限が切れています。期間限定のアップグレードオファーをお見逃しなく — より多くのパワー、モデル、自由を手に入れましょう 🎉！
            </p>
            <ul>
                <li>
                    <b>Flex プラン</b> — 年間わずか <b>$10</b>。独自のモデルを接続し、すべての高度な機能に完全アクセスできます。
                </li>
                <li>
                    <b>Lite プラン</b> — 年間契約で月額 <b>$4</b>。幅広いモデルを利用でき、コスパ抜群です。
                </li>
                <li>
                    <b>オフライン版</b> — ユーザーごとに一括支払い <b>$20</b>。独自のネットワークで安全に実行 — チームや企業に最適です。
                </li>
            </ul>
            <p className="button-group">
                <button className="upgrade-button" onClick={onUpgrade}>
                    今すぐアップグレード
                </button>
                <button className="purchased-button" onClick={() => window.location.reload()}>
                    すでに購入済み
                </button>
                <InviteEarn trigger={(
                    <div className='invite-earn-trigger cursor-pointer my-2 underline underline-offset-2'>
                        🎁 友達を招待して無料トライアル日数を獲得
                    </div>
                )} />
            </p>
            <p>
                いつでもご連絡ください：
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
