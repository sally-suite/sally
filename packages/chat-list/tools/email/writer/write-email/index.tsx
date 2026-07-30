import { ChatState, ITool } from 'chat-list/types/plugin';
import emailApi from '@api/email';
import { IChatMessage } from 'chat-list/types/message';
import { buildChatMessage, processLineBreaks } from 'chat-list/utils';
import React from 'react';
import description from './description.md';
import bodyPrompt from './body-prompt.md';

interface IRecipients {
    displayName: string;
    emailAddress: string;
}

export const main = async ({
    subject,
    body,
    to,
    cc,
    bcc,
    message,
    context
}: {
    subject: string,
    body: string,
    to: IRecipients[],
    cc: IRecipients[],
    bcc: IRecipients[],
    message: IChatMessage,
    context: ChatState
}): Promise<any> => {
    let writeSuccess = false;

    // Preprocess line breaks for all uses
    const processedBody = processLineBreaks(body);

    try {
        // 检查必要参数
        if (!subject) {
            throw new Error('Email subject is required');
        }

        // 设置邮件主题
        await emailApi.setSubject(subject);

        // 设置邮件正文（直接作为 HTML，已由模型生成内联样式 HTML 片段）
        await emailApi.setBody(processedBody, 'html');

        // 设置收件人
        if (to) {
            if (to.length > 0) {
                await emailApi.setToRecipients(to);
            }
        }

        // 设置抄送
        if (cc) {
            if (cc.length > 0) {
                await emailApi.setCCRecipients(cc);
            }
        }

        // 设置密送
        if (bcc) {
            if (bcc.length > 0) {
                await emailApi.setBCCRecipients(bcc);
            }
        }

        writeSuccess = true;
    } catch (error) {
        console.error('Failed to write email:', error);
    }

    // Show preview card with the email data
    const emailContent = processedBody;
    console.log('emailContent', emailContent);
    const emailData = { subject, body: emailContent, to: to || [], cc: cc || [], bcc: bcc || [], isHtml: true, mode: 'write' };
    console.log('emailData', emailData);
    const { appendMsg } = context;
    appendMsg(buildChatMessage(
        JSON.stringify(emailData),
        'email',
        'assistant'
    ));

    if (writeSuccess) {
        return `Email has been written to Outlook successfully. The email preview is shown above — the user can review the content, make edits, or copy it if needed.`;
    } else {
        return `Failed to write email to Outlook automatically. However, the email content is shown in the preview above — the user can copy the content manually or click "Write to Outlook" button to retry.`;
    }
};

export interface IEmailRecipient {
    displayName: string;
    emailAddress: string;
}

export default {
    "name": "write_email",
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
        "required": ["subject"]
    },
    func: main
} as unknown as ITool;