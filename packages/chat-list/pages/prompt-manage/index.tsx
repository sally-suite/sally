import React, { useState } from 'react';
import Header from 'chat-list/components/header';
import { useNavigate } from 'react-router-dom';
import PromptList from 'chat-list/components/prompt-manage';
import { useTranslation } from 'react-i18next';

/** Prompt management page (/prompt-manage). */
export default function PromptManager(props: { hideBack?: boolean; embedded?: boolean; onBack?: () => void }) {
    const { hideBack, embedded, onBack: customBack } = props;
    const [displayBack, setDisplayBack] = useState(!hideBack);
    const { t } = useTranslation(['base']);

    const navigate = useNavigate();

    const onBack = () => {
        if (customBack) {
            customBack();
            return;
        }
        navigate(-1);
    };

    return (
        <div className={`flex flex-col w-full ${embedded ? 'h-full' : 'h-screen'} dark:bg-card`}>
            <Header title={t('common.prompt_manage')} onBack={displayBack ? onBack : null} />
            <PromptList />
        </div>
    );
}
