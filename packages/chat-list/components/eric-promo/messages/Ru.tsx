import React from 'react';
import type { EricPromoMessageProps } from './types';
import InviteEarn from 'chat-list/components/invite-earn'

export default function Ru({ email, lang, onUpgrade }: EricPromoMessageProps) {
    return (
        <>
            <p>
                Здравствуйте, <b>{email},</b>
            </p>
            <p>
                Ваша текущая версия истекла. Не пропустите наши ограниченные предложения по обновлению — разблокируйте больше
                возможностей, больше моделей и больше свободы 🎉!
            </p>
            <ul>
                <li>
                    <b>План Flex</b> — всего <b>$10 в год</b>. Подключайте собственные модели и получайте полный доступ ко всем
                    продвинутым функциям.
                </li>
                <li>
                    <b>План Lite</b> — всего <b>$4 в месяц (при оплате за год)</b>. Доступ к множеству моделей по лучшей цене.
                </li>
                <li>
                    <b>Офлайн-версия</b> — одноразовый платеж <b>$20 за пользователя</b>. Работает безопасно в вашей сети — идеально
                    для команд и компаний.
                </li>
            </ul>
            <p className="button-group">
                <button className="upgrade-button" onClick={onUpgrade}>
                    Обновить сейчас
                </button>
                <button className="purchased-button" onClick={() => window.location.reload()}>
                    Уже куплено
                </button>
                <InviteEarn trigger={(
                    <div className='invite-earn-trigger cursor-pointer my-2 underline underline-offset-2'>
                        🎁 Пригласите друзей и получите бесплатные пробные дни
                    </div>
                )} />
            </p>
            <p>
                Свяжитесь с нами в любое время:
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
