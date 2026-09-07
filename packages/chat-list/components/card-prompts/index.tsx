import React from 'react';
import useChatState from 'chat-list/hook/useChatState';
import { useTranslation } from 'react-i18next';
import { buildChatMessage } from 'chat-list/utils';
import Button from '../button';
import { HelpCircle, Plus, Settings, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import Tooltip from '../tooltip';

export default function CardPrompts() {
    const { t } = useTranslation(['base']);
    const { sendMsg, prompts, setText } = useChatState();
    const navigate = useNavigate();
    const onSelect = async (item: any) => {
        // sendMsg(buildChatMessage(item.prompt, 'text', 'user'));
        setText?.(item.prompt);
    }
    const onAdd = async () => {
        navigate('/prompt-manage');
    }
    return (
        <div className='flex flex-col text-sm mt-4 mb-2'>
            <h3 className='py-1 text-base flex flex-row items-center dark:text-gray-200'>
                {t('common.prompt')}
                <Tooltip className='' tip={t('common.prompt_tip', 'Here are your saved prompts. Click to quickly send them to Sally.')}>
                    <HelpCircle className='text-gray-500 dark:text-gray-400 ml-1' height={16} width={16} />
                </Tooltip>
                <Tooltip tip={t('common.prompt_manage')} align='end' side="left">
                    <Settings
                        className='text-gray-500 dark:text-gray-400 ml-auto cursor-pointer hover:text-gray-700 dark:hover:text-gray-200'
                        height={16}
                        width={16}
                        onClick={() =>  navigate('/prompt-manage')}
                    />
                </Tooltip>
            </h3>
            <div className='grid grid-cols-1 gap-2 mt-1'>
                <div className='grid grid-cols-2 sm:grid-cols-4 gap-1 mt-2 '>
                    {
                        prompts.map((item, i) => {
                            return (
                                <div
                                    className='flex items-center justify-center py-1 px-1 text-center cursor-pointer rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-gray-800 select-none hover:bg-slate-100 dark:hover:bg-slate-700 hover:border-slate-100 dark:hover:border-slate-700 transform transition-transform duration-200 hover:scale-102 active:scale-[98%] overflow-hidden line-clamp-2 dark:text-slate-200'
                                    key={i}
                                    onClick={onSelect.bind(null, item)}
                                >
                                    {item.name}
                                </div>
                            );
                        })
                    }
                </div>
            </div>
            {/* <div className='w-full flex justify-center mt-4'>
                <Button icon={Plus} onClick={onAdd} variant='outline' >
                    {t('common.add_prompt')}
                </Button>
            </div> */}
        </div>
    );
}
