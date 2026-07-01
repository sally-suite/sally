import React from 'react';
import { ChatState } from 'chat-list/types/plugin';
import { buildChatMessage } from 'chat-list/utils';
import { CardCliConfirm } from 'chat-list/components/card-cli-confirm';

/**
 * Show a confirmation card to the user and return a Promise that
 * resolves to true (approved) or false (cancelled).
 */
export function requestUserApproval(
    command: string,
    reasonKey: string,
    context: ChatState
): Promise<boolean> {
    const { appendMsg, deleteMsg } = context;
    return new Promise<boolean>((resolve) => {
        let cardMsg: any = null;

        const handleOk = () => {
            if (cardMsg) {
                deleteMsg((cardMsg as any)._id);
            }
            resolve(true);
        };

        const handleCancel = () => {
            if (cardMsg) {
                deleteMsg((cardMsg as any)._id);
            }
            resolve(false);
        };

        const card = React.createElement(CardCliConfirm, {
            command,
            reasonKey,
            onOk: handleOk,
            onCancel: handleCancel,
        });

        cardMsg = buildChatMessage(card, 'card');
        appendMsg(cardMsg);
    });
}