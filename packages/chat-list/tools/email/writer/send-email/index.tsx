import { ChatState, ITool } from 'chat-list/types/plugin';
import { IChatMessage } from 'chat-list/types/message';
import { buildChatMessage, processLineBreaks } from 'chat-list/utils';
import React from 'react';
import description from './description.md';
import bodyPrompt from './body-prompt.md';

export interface IEmailRecipient {
    displayName?: string;
    emailAddress: string;
}

export const main = async ({
    subject,
    body,
    to,
    cc = [],
    bcc = [],
    isHtml,
    message,
    context
}: {
    subject: string,
    body: string,
    to: IEmailRecipient[],
    cc?: IEmailRecipient[],
    bcc?: IEmailRecipient[],
    isHtml?: boolean,
    message: IChatMessage,
    context: ChatState
}): Promise<any> => {
    if (!subject) {
        return 'Error: Email subject is required.';
    }

    if (!to || to.length === 0) {
        return 'Error: At least one recipient in "to" field is required.';
    }

    const { appendMsg } = context;

    // Prepare email content - body is already HTML with inline styles
    const emailContent = processLineBreaks(body);
    console.log('emailContent', emailContent);
    // Show preview card
    const emailData = { subject, body: emailContent, to, cc, bcc, isHtml: true };
    appendMsg(buildChatMessage(
        JSON.stringify(emailData),
        'email',
        'assistant'
    ));

    return `The email preview has been shown. Do NOT repeat or output the email content. Just instruct the user to review and click "Send Email".`;
};

export default {
    "name": "send_email",
    "description": description,
    "parameters": {
        "type": "object",
        "properties": {
            "subject": {
                "type": "string",
                "description": "The subject line of the email"
            },
            "body": {
                "type": "string",
                "description": bodyPrompt
            },
            "isHtml": {
                "type": "boolean",
                "description": "Whether the body content is HTML format. Default is true. The body is always generated as HTML with inline styles."
            },
            "to": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "displayName": {
                            "type": "string",
                            "description": "The display name of the recipient"
                        },
                        "emailAddress": {
                            "type": "string",
                            "description": "The email address of the recipient"
                        }
                    },
                    "required": ["emailAddress"]
                },
                "description": "Array of recipients in the To field"
            },
            "cc": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "displayName": {
                            "type": "string",
                            "description": "The display name of the CC recipient"
                        },
                        "emailAddress": {
                            "type": "string",
                            "description": "The email address of the CC recipient"
                        }
                    },
                    "required": ["emailAddress"]
                },
                "description": "Array of recipients in the CC field"
            },
            "bcc": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "displayName": {
                            "type": "string",
                            "description": "The display name of the BCC recipient"
                        },
                        "emailAddress": {
                            "type": "string",
                            "description": "The email address of the BCC recipient"
                        }
                    },
                    "required": ["emailAddress"]
                },
                "description": "Array of recipients in the BCC field"
            }
        },
        "required": ["subject", "to"]
    },
    func: main
} as unknown as ITool;