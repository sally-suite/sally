import React, { useEffect, useState } from 'react';
import useChatState from 'chat-list/hook/useChatState';

import { useTranslation } from 'react-i18next';
import Avatar from '../avatars';
import { useNavigate } from 'react-router-dom';
import { IChatPlugin } from 'chat-list/types/plugin';
interface IToolListProps {
    className?: string;
}

const AGENTS: { [x: string]: string[] } = {
    google: ['python', 'coder', 'translate', 'intelligent'],
    office: ['python', 'vba', 'translate', 'intelligent'],
    wps: ['python', 'vba', 'translate', 'intelligent']
};

/**
 * 欢迎页「Agent」卡片：按平台展示可切换的 Agent 列表
 */
export default React.memo(function ToolList(props: IToolListProps) {

    const { className } = props;
    const { t } = useTranslation(['base']);
    const { platform, plugins, setMode } = useChatState();
    const [agents, setAgents] = useState([]);
    const navigate = useNavigate();

    const onSelectAgent = (plg: IChatPlugin) => {
        setMode(plg.action, plg.mode || 'chat');
        navigate(`/${plg.action}`);
    };

    const init = () => {
        const map = AGENTS[platform] || [];
        const agents = plugins?.filter(p => map.includes(p.action));
        setAgents(agents);
    };

    useEffect(() => {
        init();
    }, []);
    return (
        <div className='flex flex-col text-sm relative'>
            <p className=' font-semibold text-lg py-1 mb-4'>
                Hi, I&apos;m Sally, Welcome. 👋
            </p>
            <p className='text-base mb-1'>
                {t('common.agents', 'Agents')}:
            </p>
            <div className='grid grid-cols-1 sm:grid-cols-1 gap-2 mt-1'>
                {
                    agents.map((plg) => {
                        return (
                            <div
                                className='flex items-center py-2 px-4 cursor-pointer rounded-2xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-gray-800 select-none hover:bg-slate-100 dark:hover:bg-gray-700 hover:border-slate-100 dark:hover:border-slate-600 transform transition-transform duration-200 hover:scale-102 active:scale-[98%] overflow-hidden'

                                key={plg.action}
                                onClick={onSelectAgent.bind(null, plg)}
                            >

                                <div className=' w-9 shrink-0' >
                                    <Avatar icon={plg.icon} />
                                </div>
                                <div className='flex flex-col items-start text-sm overflow-hidden'>
                                    <div className='font-bold text-gray-900 dark:text-gray-100 max-w-fit'>
                                        {plg.name}
                                    </div>
                                    <div className=' text-gray-700 dark:text-gray-300 w-full overflow-hidden truncate overflow-ellipsis whitespace-nowrap'>
                                        {plg.shortDescription || plg.description}
                                    </div>
                                </div>
                            </div>
                        );
                    })
                }
            </div>
        </div>

    );
});
