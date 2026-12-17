import React from 'react';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { useTranslation } from 'react-i18next';
import { cn } from 'chat-list/lib/utils';
import Button from '../button';

export default function index() {
    const messages = useSessionStore((s) => s.messages);
    const newChat = chatActions.newChat;
    const { t, } = useTranslation('base');
    return (

        <div className={cn(
            'flex flex-row justify-end items-center w-full px-1'
        )}>
            {
                messages.length > 0 && (
                    <Button className='w-auto sm:w-auto h-6' variant='secondary' onClick={newChat} >
                        {t('base:common.new_chat')}
                    </Button>
                )
            }

        </div>

    );
}
