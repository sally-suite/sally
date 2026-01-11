import React, { useState } from 'react';
import Header from 'chat-list/components/header';
import { useNavigate } from 'react-router-dom';
import CardLatexToWord from 'chat-list/components/formula-numbering'
import { useTranslation } from 'react-i18next';

export default function Latex(props: { hideBack?: boolean }) {
    const { hideBack } = props;
    const [displayBack, setDisplayBack] = useState(!hideBack);
    const { t } = useTranslation(['formula']);

    const navigate = useNavigate();

    const onBack = () => {
        // navigate to back
        navigate(-1);
    };

    return (
        <div className='flex flex-col w-full h-screen'>
            <Header title={t('numbering_title')} onBack={displayBack ? onBack : null} />
            <CardLatexToWord />
        </div>
    );
}
