import React, { useState } from 'react';
import Header from 'chat-list/components/header';
import { useNavigate } from 'react-router-dom';
import SkillList from 'chat-list/components/skill-manage';

/** Skill management page (/skill-manage). */
export default function SkillManage(props: { hideBack?: boolean; embedded?: boolean; onBack?: () => void }) {
    const { hideBack, embedded, onBack: customBack } = props;
    const [displayBack] = useState(!hideBack);
    const navigate = useNavigate();

    const onBack = () => {
        if (customBack) {
            customBack();
            return;
        }
        navigate(-1);
    };

    return (
        <div className={`flex flex-col w-full ${embedded ? 'h-full' : 'h-screen'}`}>
            <Header title="Skill Management" onBack={displayBack ? onBack : null} />
            <SkillList />
        </div>
    );
}
