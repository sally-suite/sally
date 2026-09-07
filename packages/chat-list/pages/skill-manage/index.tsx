import React, { useState } from 'react';
import Header from 'chat-list/components/header';
import { useNavigate } from 'react-router-dom';
import SkillList from 'chat-list/components/skill-manage';

/**
 * 技能管理页面（/skill-manage）
 */
export default function SkillManage(props: { hideBack?: boolean }) {
    const { hideBack } = props;
    const [displayBack] = useState(!hideBack);
    const navigate = useNavigate();

    const onBack = () => {
        navigate(-1);
    };

    return (
        <div className='flex flex-col w-full h-screen'>
            <Header title="Skill Management" onBack={displayBack ? onBack : null} />
            <SkillList />
        </div>
    );
}
