import React, { useMemo, useState } from 'react';
import { useEffect } from 'react';
// import useLocalStore from 'chat-list/hook/useLocalStore';
import Modal from "chat-list/components/modal";
import { IUserState } from 'chat-list/types/user';
import { useTranslation } from 'react-i18next';
import { getWebsiteLang } from 'chat-list/locales/i18n';
import prompts from './prompt'
import './style.css'
import { template } from 'chat-list/utils';
// import { useNavigate } from 'react-router-dom';
// import useChatState from 'chat-list/hook/useChatState';

export default function EricPromote({ points, user, loading }: { points: number, user: IUserState, loading: boolean }) {
    // const { resetList, messages, plugin, plugins } = useChatState();
    const { i18n } = useTranslation();
    // const navigate = useNavigate();
    // const [isPromoteAlert, setIsPromoteAlert] = useState(false);
    // const { value: isPromoteAlert, setValue: setIsPromoteAlert, } = useLocalStore<boolean>('sally-promote-alert', false);
    const [showAlert, setShowAlert] = useState(false);

    const lang = useMemo(() => {
        return getWebsiteLang()
    }, [i18n.resolvedLanguage])

    const message = useMemo(() => {
        const prompt = prompts[i18n.resolvedLanguage] || prompts['en-US'];
        if (prompt) {
            return template(prompt, { email: user.email || '', lang });
        }
        return '';
    }, [lang, i18n, user]);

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
                <div className='version-expired-notice text-sm' lang={lang}
                    dangerouslySetInnerHTML={{ __html: message }}
                >

                </div>
            </Modal >
        );
    }
    return null;
}