import React from 'react';
import useChatState from 'chat-list/hook/useChatState';
import { useTranslation } from 'react-i18next';
import { buildChatMessage } from 'chat-list/utils';
import Button from '../button';
import { Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function CardPrompts() {
    const { t } = useTranslation(['base', 'tool']);
    const { sendMsg, prompts } = useChatState();
    const navigate = useNavigate();
    const onSelect = async (item: any) => {
        sendMsg(buildChatMessage(item.prompt, 'text', 'user'));
    }
    const onAdd = async () => {
        navigate('/prompt-manage');
    }
    return (
        <div className='flex flex-col text-sm mb-96'>
            <div className='grid grid-cols-1 gap-2 mt-1'>
                <div className='grid grid-cols-2 sm:grid-cols-4 gap-1 mt-2 '>
                    {
                        prompts.map((item, i) => {
                            return (
                                <div
                                    className='flex items-center justify-center py-1 px-1 text-center cursor-pointer rounded-xl border border-slate-200 bg-white select-none hover:bg-slate-100 hover:border-slate-100 transform transition-transform duration-200 hover:scale-102 active:scale-[98%] overflow-hidden'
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
            <div className='w-full flex justify-center mt-4'>
                <Button icon={Plus} onClick={onAdd} variant='outline' >
                    {t('common.add_prompt')}
                </Button>
            </div>
        </div>
    );
}
