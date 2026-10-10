import React from 'react';
import PageHeader from 'chat-list/components/header';
import { useNavigate } from 'react-router-dom';
import SkillHub from 'chat-list/components/skills-panel/skillhub';

const SkillStore = () => {
    const navigate = useNavigate();

    return (
        <div className="flex flex-col h-screen dark:bg-black">
            <PageHeader title="Skill Hub" onBack={() => navigate(-1)} />
            <div className="flex-1 min-h-0 overflow-hidden">
                <SkillHub />
            </div>
        </div>
    );
};

export default SkillStore;
