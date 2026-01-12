import React from 'react';
import type { EricPromoMessageProps } from './types';
import InviteEarn from 'chat-list/components/invite-earn'

export default function Fr({ email, lang, onUpgrade }: EricPromoMessageProps) {
    return (
        <>
            <p>
                Bonjour <b>{email},</b>
            </p>
            <p>
                Votre version actuelle a expiré. Ne manquez pas nos offres de mise à niveau à durée limitée — débloquez plus de
                puissance, plus de modèles et plus de liberté 🎉 !
            </p>
            <ul>
                <li>
                    <b>Plan Flex</b> — Seulement <b>10 $/an</b>. Connectez vos propres modèles et profitez d'une flexibilité totale
                    avec un accès complet à toutes les fonctionnalités avancées.
                </li>
                <li>
                    <b>Plan Lite</b> — Seulement <b>4 $/mois (annuel)</b>. Accédez à une large gamme de modèles et profitez du
                    meilleur rapport qualité-prix.
                </li>
                <li>
                    <b>Version hors ligne</b> — Paiement unique de <b>20 $/utilisateur</b>. Utilisez-le en toute sécurité sur votre
                    propre réseau — idéal pour les équipes et les entreprises.
                </li>
            </ul>
            <p className="button-group">
                <button className="upgrade-button" onClick={onUpgrade}>
                    Mettre à niveau maintenant
                </button>
                <button className="purchased-button" onClick={() => window.location.reload()}>
                    Déjà acheté
                </button>
                <InviteEarn trigger={(
                    <div className='invite-earn-trigger cursor-pointer my-2 underline underline-offset-2'>
                        🎁 Invitez des amis et gagnez des jours d'essai gratuits
                    </div>
                )} />
            </p>
            <p>
                Contactez-nous à tout moment :
            </p>
            <ul>
                <li>Whatsapp : <a target='_blank' rel="noreferrer"
                    href="https://wa.me/8619066504137">https://wa.me/8619066504137</a></li>
                <li>Discord : <a target='_blank' rel="noreferrer"
                    href="https://discord.gg/txPgpZmv36">https://discord.gg/txPgpZmv36</a></li>
                <li>Email : <a target='_blank' rel="noreferrer" href="mailto:sally-suite@hotmail.com">sally-suite@hotmail.com</a>
                </li>
            </ul>
        </>
    );
}
