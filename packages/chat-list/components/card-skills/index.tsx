import React, { useEffect, useState } from 'react';
import useChatState from 'chat-list/hook/useChatState';
import { useTranslation } from 'react-i18next';
import { snakeToWords } from 'chat-list/utils';
import { HelpCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import Tooltip from '../tooltip';
import { UserSkill } from 'chat-list/service/history';
import { skillList } from 'chat-list/skills'
export default function CardSkills() {
    const { t } = useTranslation(['base', 'skill']);
    const { sendMsg, docType, setText } = useChatState();
    const navigate = useNavigate();

    const [skills, setSkills] = useState<UserSkill[]>([]);

    const loadData = async () => {
        const skills = await skillList(docType) as any;
        console.log('skills', skills);
        setSkills(skills);
    };

    useEffect(() => {
        loadData();
    }, []);

    const onSelect = async (item: UserSkill) => {
        setText(`/${item.name} `)
    };

    const onAdd = async () => {
        navigate('/skill-manage');
    };

    return (
        <div className='flex flex-col text-sm mt-4 mb-96'>
            <h3 className='py-1 text-base flex flex-row items-center'>
                {t('common.skill', 'Skills')}
                <Tooltip className='' tip={t('common.skill_tip', 'Click to quickly use skills in chat.')}>
                    <HelpCircle className='text-gray-500 dark:text-gray-400 ml-1' height={16} width={16} />
                </Tooltip>
            </h3>
            <div className='grid grid-cols-1 gap-2 mt-1'>
                <div className='grid grid-cols-2 sm:grid-cols-4 gap-1 mt-2 '>
                    {skills.map((item, i) => (
                        <div
                            className='flex items-center justify-center py-1 px-1 text-center cursor-pointer rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-gray-800 select-none hover:bg-slate-100 dark:hover:bg-slate-700 hover:border-slate-100 dark:hover:border-slate-700 transform transition-transform duration-200 hover:scale-102 active:scale-[98%] overflow-hidden line-clamp-2 dark:text-slate-200'
                            key={i}
                            onClick={onSelect.bind(null, item)}
                        >
                            {item.displayName || t(`skill:${item.name}`, snakeToWords(item.name))}
                        </div>
                    ))}
                </div>
            </div>
            {/* <div className='w-full flex justify-center mt-4'>
                <Button icon={Plus} onClick={onAdd} variant='outline' >
                    {t('common.add_skill', 'Add Skill')}
                </Button>
            </div> */}
        </div>
    );
}
