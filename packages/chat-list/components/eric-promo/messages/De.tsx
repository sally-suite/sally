import React from 'react';
import type { EricPromoMessageProps } from './types';
import InviteEarn from 'chat-list/components/invite-earn'

export default function De({ email, lang, onUpgrade }: EricPromoMessageProps) {
    return (
        <>
            <p>
                Hallo <b>{email},</b>
            </p>
            <p>
                Ihre aktuelle Version ist abgelaufen. Verpassen Sie nicht unsere zeitlich begrenzten Upgrade-Angebote — mehr
                Leistung, mehr Modelle und mehr Freiheit 🎉!
            </p>
            <ul>
                <li>
                    <b>Flex-Plan</b> — Nur <b>$10/Jahr</b>. Verbinden Sie Ihre eigenen Modelle und genießen Sie volle Flexibilität
                    mit vollständigem Zugriff auf alle erweiterten Funktionen.
                </li>
                <li>
                    <b>Lite-Plan</b> — Nur <b>$4/Monat (jährlich)</b>. Zugriff auf eine Vielzahl von Modellen und das beste
                    Preis-Leistungs-Verhältnis.
                </li>
                <li>
                    <b>Offline-Version</b> — Einmalzahlung <b>$20/Benutzer</b>. Sicher in Ihrem eigenen Netzwerk ausführen — ideal
                    für Teams und Unternehmen.
                </li>
            </ul>
            <p className="button-group">
                <button className="upgrade-button" onClick={onUpgrade}>
                    Jetzt upgraden
                </button>
                <button className="purchased-button" onClick={() => window.location.reload()}>
                    Bereits gekauft
                </button>
                <InviteEarn trigger={(
                    <div className='invite-earn-trigger cursor-pointer my-2 underline underline-offset-2'>
                        🎁 Lade Freunde ein und verdiene kostenlose Testtage
                    </div>
                )} />
            </p>
            <p>
                Kontaktieren Sie uns jederzeit:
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
