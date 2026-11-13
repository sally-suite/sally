import React from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from 'chat-list/components/ui/dialog';
import Button from 'chat-list/components/button';
import i18n from 'chat-list/locales/i18n';

export type NewChatMode = 'terminate' | 'background' | 'cancel';

interface INewChatConfirmProps {
    open: boolean;
    onDecide: (mode: NewChatMode) => void;
}

/**
 * Three-way confirmation shown when the user starts a new chat while an agent
 * run is still executing (design doc §5.2):
 * - terminate: cancel the server run, keep everything produced up to the
 *   cancel point (already persisted incrementally), then start the new chat;
 * - background: leave the server run alive — it keeps executing and persisting
 *   server-side, and the client re-attaches (/status + /events) when the user
 *   returns to the conversation;
 * - cancel: stay in the current conversation.
 */
export default function NewChatConfirm({ open, onDecide }: INewChatConfirmProps) {
    return (
        <Dialog open={open} onOpenChange={(o) => { if (!o) onDecide('cancel'); }}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>
                        {i18n.t('agent:agent_loop.new_chat_title', 'Task is still running')}
                    </DialogTitle>
                    <DialogDescription>
                        {i18n.t('agent:agent_loop.new_chat_desc', 'The agent is still executing in this conversation. You can stop it (everything produced so far is kept), let it keep running in the background, or stay here.')}
                    </DialogDescription>
                </DialogHeader>
                <DialogFooter className="flex flex-row gap-2 justify-end">
                    <Button variant="secondary" onClick={() => onDecide('background')}>
                        {i18n.t('agent:agent_loop.new_chat_background', 'Run in background')}
                    </Button>
                    <Button variant="destructive" onClick={() => onDecide('terminate')}>
                        {i18n.t('agent:agent_loop.new_chat_terminate', 'Stop & new chat')}
                    </Button>
                    <Button variant="ghost" onClick={() => onDecide('cancel')}>
                        {i18n.t('agent:agent_loop.new_chat_cancel', 'Cancel')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
