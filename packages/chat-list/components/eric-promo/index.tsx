import React, { useMemo, useState } from 'react';
import { useEffect } from 'react';
// import useLocalStore from 'chat-list/hook/useLocalStore';
import Modal from "chat-list/components/modal";
import { IUserState } from 'chat-list/types/user';
import { useTranslation } from 'react-i18next';
import { getWebsiteLang } from 'chat-list/locales/i18n';
import prompts from './prompt';
import './style.css';
// import { useNavigate } from 'react-router-dom';
import { chatActions } from 'chat-list/store/chat-adapter';

declare const wps: any;


export default function EricPromote({ points, user, loading }: { points: number, user: IUserState, loading: boolean }) {
    const platform = chatActions.platform;
    const { i18n } = useTranslation();
    // const navigate = useNavigate();
    // const [isPromoteAlert, setIsPromoteAlert] = useState(false);
    // const { value: isPromoteAlert, setValue: setIsPromoteAlert, } = useLocalStore<boolean>('sally-promote-alert', false);
    const [showAlert, setShowAlert] = useState(false);

    const lang = useMemo(() => {
        return getWebsiteLang()
    }, [i18n.resolvedLanguage])

    const MessageComponent = useMemo(() => {
        const Component = prompts[i18n.resolvedLanguage as keyof typeof prompts] || prompts['en-US'];
        return Component;
    }, [i18n.resolvedLanguage]);

    const onUpgrade = () => {
        const lang = getWebsiteLang();
        const url = `https://www.sally.bot/${lang}/pricing`
        if ((window as any).wps != null) {
            (window as any).wps.OAAssist.ShellExecute(url);
        } else {
            document.getElementById('sally-link')?.click();
            // window.open(url, '_blank');
        }
    }

    useEffect(() => {
        if (loading) {
            return;
        }
        if (!user.isAuthenticated) {
            return;
        }
        if (user.version !== 'trial') {
            return;
        }

        if (points <= 0 && Date.now() > user.exp) {
            setShowAlert(true);
        }
    }, [loading, points, user]);

    if (loading) {
        return null;
    }
    if (!user.isAuthenticated) {
        return null;
    }


    if (showAlert) {
        return (
            <Modal
                closeText=""
                confirmText=''
                showClose={false}
                hideHeaderClose={true}
                showConfirm={false}
                title={""}
                open={showAlert}
            // onClose={() => setShowAlert(false)}
            >
                <div className='version-expired-notice text-sm' lang={lang}>
                    <MessageComponent email={user.email || ''} lang={lang} onUpgrade={onUpgrade} />
                    <a target="_blank" id="sally-link" className="" rel="noreferrer" href={`https://www.sally.bot/${lang}/pricing`}>
                    </a>
                </div>
            </Modal >
        );
    }
    return null;
}
