import React from 'react';
import { chatActions } from 'chat-list/store/chat-adapter';
import { useSidebarNavigation } from 'chat-list/store/sidebar-subpage';
import { useTranslation } from 'react-i18next';
import { HelpCircle, Settings } from 'lucide-react';
import Tooltip from '../tooltip';
import TipRow from '../tip-row';

/**
 * Welcome prompts card — fill composer on click
 */
export default function CardPrompts() {
    const { t } = useTranslation(['base']);
    const sendMsg = chatActions.sendMsg;
    const prompts = chatActions.prompts;
    const setText = chatActions.setText;
    const navigateSidebar = useSidebarNavigation();
    const onSelect = async (item: any) => {
        setText?.(item.prompt);
    }
    return (
        <div className='flex flex-col text-sm mt-4 mb-2'>
            <h3 className='py-1 text-base flex flex-row items-center dark:text-gray-200'>
                {t('common.prompt')}
                <Tooltip className='' align='start' side='bottom' tip={t('common.prompt_tip', 'Here are your saved prompts. Click to quickly send them to Sally.')}>
                    <HelpCircle className='text-gray-500 dark:text-muted-foreground ml-1' height={16} width={16} />
                </Tooltip>
                <Tooltip tip={t('common.prompt_manage')} align='end' side="bottom">
                    <Settings
                        className='text-gray-500 dark:text-muted-foreground ml-auto cursor-pointer hover:text-gray-700 dark:hover:text-gray-200'
                        height={16}
                        width={16}
                        onClick={() =>  navigateSidebar('/prompt-manage')}
                    />
                </Tooltip>
            </h3>
            <div className='grid grid-cols-1 gap-2 mt-1'>
                <div className='grid grid-cols-2 sm:grid-cols-4 gap-1 mt-2 '>
                    {
                        prompts.map((item, i) => {
                            return (
                                <div
                                    className='flex items-center justify-center py-1 px-1 text-center cursor-pointer rounded-xl border border-slate-200 dark:border-border bg-white dark:bg-secondary select-none hover:bg-slate-100 dark:hover:bg-accent hover:border-slate-100 dark:hover:border-border transform transition-transform duration-200 hover:scale-102 active:scale-[98%] overflow-hidden line-clamp-2 dark:text-foreground'
                                    key={i}
                                    onClick={onSelect.bind(null, item)}
                                >
                                    {item.name}
                                </div>
                            );
                        })
                    }
                </div>
                <TipRow text={t('common.prompt_save_tip', 'Tip: Click the + icon below a message to save it as a prompt.')} storageKey='prompt_save_tip_dismissed' />
            </div>
        </div>
    );
}
