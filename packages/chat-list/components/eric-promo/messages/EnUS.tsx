import React from 'react';
import type { EricPromoMessageProps } from './types';
import InviteEarn from 'chat-list/components/invite-earn'

export default function EnUS({ email, lang, onUpgrade }: EricPromoMessageProps) {
    return (
        <>
            <p>
                Dear <b>{email},</b>
            </p>
            <p>
                Your current version has expired, Don't miss our limited-time upgrade deals 🎉!
            </p>
            <ul>
                <li>
                    <b>Flex Plan</b> — Only <b>$10/year</b>. Connect your own models and enjoy full flexibility with complete access
                    to all advanced features.
                </li>
                <li>
                    <b>Lite Plan</b> — Just <b>$4/month (Annually)</b>. Access a wide range of models and enjoy the best value for
                    money.
                </li>
                <li>
                    <b>Offline Version</b> — One-time payment of <b>$20/user</b>. Run it securely on your own network — perfect for
                    teams and enterprises.
                </li>
            </ul>
            <p className="button-group">
                <button className="upgrade-button" onClick={onUpgrade}>
                    Upgrade Now
                </button>
                <button className="purchased-button" onClick={() => window.location.reload()}>
                    Already Purchased
                </button>
                <InviteEarn trigger={(
                    <div className='invite-earn-trigger cursor-pointer my-2 underline underline-offset-2'>
                        🎁 Invite friends to earn free trial days
                    </div>
                )} />
            </p>
            <p>
                Get in touch with us anytime:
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
