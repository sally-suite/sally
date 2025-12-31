import React from 'react';
import type { EricPromoMessageProps } from './types';
import InviteEarn from 'chat-list/components/invite-earn'

export default function Es({ email, lang, onUpgrade }: EricPromoMessageProps) {
    return (
        <>
            <p>
                Hola <b>{email},</b>
            </p>
            <p>
                Su versión actual ha expirado. No se pierda nuestras ofertas de actualización por tiempo limitado — desbloquee más
                potencia, más modelos y más libertad 🎉!
            </p>
            <ul>
                <li>
                    <b>Plan Flex</b> — Solo <b>$10/año</b>. Conecte sus propios modelos y disfrute de total flexibilidad con acceso
                    completo a todas las funciones avanzadas.
                </li>
                <li>
                    <b>Plan Lite</b> — Solo <b>$4/mes (anual)</b>. Acceda a una amplia gama de modelos y obtenga la mejor relación
                    calidad-precio.
                </li>
                <li>
                    <b>Versión offline</b> — Pago único de <b>$20/usuario</b>. Funciona de manera segura en su propia red — perfecto
                    para equipos y empresas.
                </li>
            </ul>
            <p className="button-group">
                <button className="upgrade-button" onClick={onUpgrade}>
                    Actualizar ahora
                </button>
                <button className="purchased-button" onClick={() => window.location.reload()}>
                    Ya comprado
                </button>
                <InviteEarn trigger={(
                    <div className='invite-earn-trigger cursor-pointer my-2 underline underline-offset-2'>
                        🎁 Invita a amigos y gana días de prueba gratuitos
                    </div>
                )} />
            </p>
            <p>
                Contáctenos en cualquier momento:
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
