import { ITableOption } from "chat-list/types/api/sheet";
import { buildHtml } from "chat-list/utils";
import { parseDocument } from 'chat-list/utils/file'
import { AttachmentResult } from 'chat-list/types/api/email'
import { getGraphAccessToken } from "./outlook-auth";

export const insertText = async (text: string, options: {
    type?: 'text' | 'html' | 'title' | 'paragraph',
    position?: string
} = {
        type: 'html',
        position: ''
    }): Promise<void> => {
    const { type = 'html' } = options;

    return new Promise((resolve, reject) => {
        Office.context.mailbox.item.body.getTypeAsync(async (asyncResult) => {
            if (asyncResult.status === Office.AsyncResultStatus.Failed) {
                console.log(asyncResult.error.message);
                return;
            }

            // Insert data of the appropriate type into the body.
            if (asyncResult.value === Office.CoercionType.Html) {
                const html = type === 'html' ? text : await buildHtml(text)
                // Insert HTML into the body.
                Office.context.mailbox.item.body.setSelectedDataAsync(html,
                    { coercionType: Office.CoercionType.Html, asyncContext: { optionalVariable1: 1, optionalVariable2: 2 } },
                    (asyncResult) => {
                        if (asyncResult.status === Office.AsyncResultStatus.Succeeded) {
                            resolve();
                        } else if (asyncResult.status === Office.AsyncResultStatus.Failed) {
                            console.log(asyncResult.error.message);
                            reject(asyncResult.error.message)
                            return;
                        }
                    });
            }
            else {
                // Insert plain text into the body.
                Office.context.mailbox.item.body.setSelectedDataAsync(text,
                    { coercionType: Office.CoercionType.Text, asyncContext: { optionalVariable1: 1, optionalVariable2: 2 } },
                    (asyncResult) => {
                        if (asyncResult.status === Office.AsyncResultStatus.Succeeded) {
                            resolve();
                        } else if (asyncResult.status === Office.AsyncResultStatus.Failed) {
                            console.log(asyncResult.error.message);
                            reject(asyncResult.error.message)
                            return;
                        }
                    });
            }
        });
    })
}

export const insertImage = async (base64: string, width?: number, height?: number, altTitle?: string, altDescription?: string) => {
    return Promise.resolve()
}

export const insertTable = async (values: string[][], options: ITableOption) => {
    const {
        headerRowColor = '#80cf9c',
        headerFontColor = '#000000',
        firstRowColor = '#ffffff',
        secondRowColor = '#eaf8f0',
        footerRowColor = '#bbe7cc',
        borderColor = '#EDEDED',
        rowFontColor = '#000000',
        theme = 'LIGHT_GREY',
    } = options;

    return new Promise(async (resolve, reject) => {
        try {
            // 创建表格元素
            let table = `<table style="border-collapse: collapse; border: 1px solid ${borderColor}; width: 100%;">`;

            // 构建表头行
            if (values.length > 0) {
                table += `<tr style="background-color: ${headerRowColor}; color: ${headerFontColor};">`;
                for (let headerCell of values[0]) {
                    table += `<th style="border: 1px solid ${borderColor}; padding: 8px;">${headerCell}</th>`;
                }
                table += '</tr>';
            }

            // 构建表格主体
            for (let i = 1; i < values.length; i++) {
                const rowColor = i % 2 === 0 ? secondRowColor : firstRowColor;
                table += `<tr style="background-color: ${rowColor}; color: ${rowFontColor};">`;
                for (let cell of values[i]) {
                    table += `<td style="border: 1px solid ${borderColor}; padding: 8px;">${cell}</td>`;
                }
                table += '</tr>';
            }

            // 构建页脚行（可选）
            if (options.footerRowColor) {
                table += `<tr style="background-color: ${footerRowColor}; color: ${rowFontColor};">`;
                for (let footerCell of values[values.length - 1]) {
                    table += `<td style="border: 1px solid ${borderColor}; padding: 8px;">${footerCell}</td>`;
                }
                table += '</tr>';
            }

            table += '</table>';

            await insertText(table, { type: 'html' })
            resolve(null);
        } catch (error) {
            reject(error);
        }
    });
};


export const getSelectedText = async (): Promise<string> => {
    // return new Promise((resolve, reject) => {
    //     if (Office.context.mailbox.item && Office.context.mailbox.item.getSelectedDataAsync) {
    //         Office.context.mailbox.item.getSelectedDataAsync(Office.CoercionType.Text, function (result: any) {
    //             if (result.status === Office.AsyncResultStatus.Succeeded) {
    //                 // console.log("Selected text: " + result.value);
    //                 resolve(result?.value?.data)
    //                 // callback(result.value);
    //             } else {
    //                 resolve(null)
    //                 console.error("Error getting selected text: " + result.error.message);
    //             }
    //         });
    //     } else {
    //         resolve(null)
    //     }
    // });
    const result = await getSelectedTextAndType();
    return result?.text;
}

const getBodyText = async (): Promise<{ text: string, type: 'email' }> => {
    return new Promise((resolve, reject) => {
        if (Office.context.mailbox.item && Office.context.mailbox.item.body) {
            Office.context.mailbox.item.body.getAsync(Office.CoercionType.Text, function (result: any) {
                console.log(result)
                if (result.status === Office.AsyncResultStatus.Succeeded) {
                    // console.log("Selected text: " + result.value);
                    // resolve(result?.value)
                    resolve({ text: result?.value, type: 'email' })
                } else {
                    resolve(null)
                }
            });
        } else {
            resolve(null)
        }
    })

}

export const getSelectedTextAndType = async (): Promise<{ text: string, type: 'text' | 'email' }> => {
    return new Promise((resolve, reject) => {
        if (Office.context.mailbox.item && Office.context.mailbox.item.getSelectedDataAsync) {
            Office.context.mailbox.item.getSelectedDataAsync(Office.CoercionType.Text, function (result: any) {
                if (result.status === Office.AsyncResultStatus.Succeeded) {
                    // console.log("Selected text: " + result.value);
                    resolve({ text: result?.value?.data, type: 'text' })
                    // callback(result.value);
                } else {
                    resolve(null)
                    console.error("Error getting selected text: " + result.error.message);
                }
            });
        } else if (Office.context.mailbox.item && Office.context.mailbox.item.body) {
            Office.context.mailbox.item.body.getAsync(Office.CoercionType.Text, function (result: any) {
                console.log(result)
                if (result.status === Office.AsyncResultStatus.Succeeded) {
                    // console.log("Selected text: " + result.value);
                    // resolve(result?.value)
                    resolve({ text: result?.value, type: 'email' })
                } else {
                    resolve(null)
                }
            });
        } else {
            resolve(null)
        }

    })
}


/**
 * 辅助：将 Office.EmailAddressDetails[] 格式化为 "显示名 <邮件地址>" 列表
 */
function formatRecipients(recipients: Office.EmailAddressDetails[] | null | undefined): string {
    if (!recipients || recipients.length === 0) return '';
    return recipients
        .map(r => r.displayName ? `${r.displayName} <${r.emailAddress}>` : r.emailAddress)
        .join('; ');
}

/**
 * 在撰写模式下异步获取收件人列表
 */
function getRecipientsAsync(
    field: Office.Recipients
): Promise<Office.EmailAddressDetails[]> {
    return new Promise((resolve) => {
        field.getAsync((result) => {
            if (result.status === Office.AsyncResultStatus.Succeeded) {
                resolve(result.value || []);
            } else {
                resolve([]);
            }
        });
    });
}

/**
 * 在撰写模式下异步获取字符串字段（如 subject）
 */
function getStringFieldAsync(
    field: { getAsync: (callback: (result: Office.AsyncResult<string>) => void) => void }
): Promise<string> {
    return new Promise((resolve) => {
        field.getAsync((result) => {
            if (result.status === Office.AsyncResultStatus.Succeeded) {
                resolve(result.value || '');
            } else {
                resolve('');
            }
        });
    });
}

/**
 * 获取当前邮件的完整内容，包括发件人、收件人、主题、日期，以及正文。
 * 同时兼容阅读模式（Read）和撰写模式（Compose）。
 */
export const getDocumentContent = async (): Promise<string> => {
    const item = Office.context.mailbox.item;
    if (!item) return '';

    const isCompose = typeof item.getSelectedDataAsync === 'function';

    let subject = '';
    let fromStr = '';
    let toStr = '';
    let ccStr = '';
    let bccStr = '';
    let dateStr = '';
    let bodyText = '';

    if (isCompose) {
        // ---- 撰写模式：大部分属性需要异步获取 ----
        const [subjectVal, toRecipients, ccRecipients, bccRecipients] = await Promise.all([
            getStringFieldAsync(item.subject as any),
            getRecipientsAsync(item.to),
            getRecipientsAsync(item.cc),
            (item as any).bcc ? getRecipientsAsync((item as any).bcc) : Promise.resolve([]),
        ]);

        subject = subjectVal;
        toStr = formatRecipients(toRecipients);
        ccStr = formatRecipients(ccRecipients);
        bccStr = formatRecipients(bccRecipients);

        // 撰写模式下发件人即当前用户
        const userProfile = Office.context.mailbox.userProfile;
        fromStr = userProfile
            ? `${userProfile.displayName} <${userProfile.emailAddress}>`
            : '';
    } else {
        // ---- 阅读模式：大部分属性可以同步读取 ----
        subject = (item as any).subject || '';

        const from: Office.EmailAddressDetails = (item as any).from;
        fromStr = from
            ? (from.displayName ? `${from.displayName} <${from.emailAddress}>` : from.emailAddress)
            : '';

        toStr = formatRecipients((item as any).to);
        ccStr = formatRecipients((item as any).cc);

        // 日期：阅读模式下为 dateTimeCreated / dateTimeModified
        const dateVal: Date = (item as any).dateTimeCreated;
        dateStr = dateVal ? dateVal.toLocaleString() : '';
    }

    // 获取正文（纯文本）
    const bodyResult = await getBodyText();
    bodyText = bodyResult?.text || '';

    // 拼接为结构化文本，方便 AI 理解
    const lines: string[] = [];
    if (subject) lines.push(`Subject: ${subject}`);
    if (fromStr) lines.push(`From: ${fromStr}`);
    if (toStr) lines.push(`To: ${toStr}`);
    if (ccStr) lines.push(`Cc: ${ccStr}`);
    if (bccStr) lines.push(`Bcc: ${bccStr}`);
    if (dateStr) lines.push(`Date: ${dateStr}`);
    if (bodyText) {
        lines.push('');
        lines.push(`Body:\n${bodyText}`);
    }

    return lines.join('\n');
}

let timer: any;
const loopSelectedText = (callback: (text: string, type: 'text' | 'email') => void) => {
    timer = setTimeout(async () => {
        const result = await getSelectedTextAndType();

        if (result) {
            const { text, type } = result;
            if (callback) {
                callback(text, type);
            }
        }

        await loopSelectedText(callback);
    }, 1000);
}

export const registSelectEvent = (callback: (text: string, type: 'text' | 'email') => void) => {
    loopSelectedText((txt, type) => {
        callback(txt, type);
    })
    return () => {
        if (timer) {
            clearTimeout(timer);
        }
    }
}

export const deselect = () => {

}


export const getSelectedImageInfo = (): Promise<{ title: string, description: string }> => {
    return null;
}


/**
 * Office附件类型
 */
interface OfficeAttachment {
    id: string;
    name: string;
    attachmentType: Office.MailboxEnums.AttachmentType;
    size: number;
    contentType?: string;
}

/**
 * 附件内容结果类型
 */
interface AttachmentContentResult {
    content: string;
    format: string;
}

/**
 * 读取所有文本类型的附件
 * @returns {Promise<AttachmentResult[]>} 附件名称和内容数组
 */
export async function getAttachments(): Promise<AttachmentResult[]> {
    return new Promise((resolve, reject) => {
        const item = Office.context.mailbox.item;

        if (!item || !item.attachments) {
            resolve([]);
            return;
        }

        const attachments = item.attachments;

        // 支持的文本文件扩展名
        const textExtensions = ['.txt', '.md', '.pdf', '.doc', '.docx'];

        // 筛选文本附件
        const textAttachments = attachments.filter((att: OfficeAttachment) => {
            const ext = getFileExtension(att.name);
            return textExtensions.includes(ext);
        });

        if (textAttachments.length === 0) {
            resolve([]);
            return;
        }

        const results: AttachmentResult[] = [];
        let completed = 0;

        // 读取每个附件
        textAttachments.forEach((attachment: OfficeAttachment) => {
            item.getAttachmentContentAsync(
                attachment.id,
                { asyncContext: { name: attachment.name } },
                async (result: Office.AsyncResult<AttachmentContentResult>) => {
                    if (result.status === Office.AsyncResultStatus.Succeeded) {
                        try {
                            const content = await parseAttachmentContent(
                                result.value.content,
                                result.asyncContext.name
                            );

                            results.push({
                                name: result.asyncContext.name,
                                content: content
                            });
                        } catch (error) {
                            console.error(`解析附件失败: ${result.asyncContext.name}`, error);
                            results.push({
                                name: result.asyncContext.name,
                                content: `[解析失败: ${error instanceof Error ? error.message : '未知错误'}]`
                            });
                        }
                    } else {
                        console.error(`读取附件失败: ${result.asyncContext.name}`, result.error);
                        results.push({
                            name: result.asyncContext.name,
                            content: '[读取失败]'
                        });
                    }

                    completed++;
                    if (completed === textAttachments.length) {
                        resolve(results);
                    }
                }
            );
        });
    });
}

/**
 * 解析附件内容，复用现有的 parseDocument 函数
 * @param {string} base64Content - Base64编码的内容
 * @param {string} fileName - 文件名
 * @returns {Promise<string>} 解析后的文本内容
 */
async function parseAttachmentContent(base64Content: string, fileName: string): Promise<string> {
    // 将 Base64 内容转换为 File 对象
    const file = base64ToFile(base64Content, fileName);
    console.log(file)
    // 复用现有的 parseDocument 函数
    return parseDocument(file);
}

/**
 * 将 Base64 内容转换为 File 对象
 * @param {string} base64Content - Base64编码的内容
 * @param {string} fileName - 文件名
 * @returns {File} File对象
 */
function base64ToFile(base64Content: string, fileName: string): File {
    // 解码 Base64
    const binary = atob(base64Content);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }

    // 根据文件扩展名确定 MIME 类型
    const mimeType = getMimeType(fileName);

    // 创建 Blob
    const blob = new Blob([bytes], { type: mimeType });

    // 创建 File 对象
    return new File([blob], fileName, { type: mimeType });
}

/**
 * 根据文件名获取 MIME 类型
 * @param {string} fileName - 文件名
 * @returns {string} MIME类型
 */
function getMimeType(fileName: string): string {
    const ext = getFileExtension(fileName);

    const mimeTypes: Record<string, string> = {
        '.txt': 'text/plain',
        '.md': 'text/plain',
        '.pdf': 'application/pdf',
        '.doc': 'application/msword',
        '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    };

    return mimeTypes[ext] || 'application/octet-stream';
}

/**
 * 获取文件扩展名
 * @param {string} fileName - 文件名
 * @returns {string} 扩展名（小写，包含点）
 */
function getFileExtension(fileName: string): string {
    const match = fileName.match(/\.[^.]+$/);
    return match ? match[0].toLowerCase() : '';
}


// export const getAttachmentContent = (): Promise<string> => {
//     return new Promise((resolve, reject) => {
//         const item = Office.context.mailbox.item;
//         item.attachments.getAsync((asyncResult) => {
//             if (asyncResult.status === Office.AsyncResultStatus.Failed) {
//                 reject(asyncResult.error.message);
//                 return;
//             }
//             resolve(asyncResult.value);
//         });
//     })
// }


export function runScript(code: string) {
    eval(`(${code})()`);
}


export const insertTitle = (subject: string) => {
    return new Promise((resolve, reject) => {
        const item = Office.context.mailbox.item;
        item.subject.setAsync(subject, { asyncContext: { optionalVariable1: 1, optionalVariable2: 2 } },
            (asyncResult) => {
                if (asyncResult.status === Office.AsyncResultStatus.Failed) {
                    console.error("Action failed with error: " + asyncResult.error.message);
                    reject(asyncResult.error.message);
                    return;
                }
                resolve(null)
                /*
                  The subject was successfully set.
                  Run additional operations appropriate to your scenario and
                  use the optionalVariable1 and optionalVariable2 values as needed.
                */
            });
    })
}
export const insertParagraph = (body?: string) => {
    return new Promise((resolve, reject) => {
        const item = Office.context.mailbox.item;
        item.body.getTypeAsync((asyncResult) => {
            if (asyncResult.status === Office.AsyncResultStatus.Failed) {
                reject(asyncResult.error.message);
                return;
            }

            // Prepend data of the appropriate type to the body.
            if (asyncResult.value === Office.CoercionType.Html) {
                // Prepend HTML to the body.
                item.body.prependAsync(body,
                    { coercionType: Office.CoercionType.Html, asyncContext: { optionalVariable1: 1, optionalVariable2: 2 } },
                    (asyncResult) => {
                        if (asyncResult.status === Office.AsyncResultStatus.Failed) {
                            console.log(asyncResult.error.message);
                            reject(asyncResult.error.message);
                            return;
                        }
                        resolve(null)
                        /*
                          Run additional operations appropriate to your scenario and
                          use the optionalVariable1 and optionalVariable2 values as needed.
                        */
                    });
            }
            else {
                // Prepend plain text to the body.
                item.body.prependAsync(
                    body,
                    { coercionType: Office.CoercionType.Text, asyncContext: { optionalVariable1: 1, optionalVariable2: 2 } },
                    (asyncResult) => {
                        if (asyncResult.status === Office.AsyncResultStatus.Failed) {
                            console.log(asyncResult.error.message);
                            reject(asyncResult.error.message);
                            return;
                        }
                        resolve(null)
                        /*
                          Run additional operations appropriate to your scenario and
                          use the optionalVariable1 and optionalVariable2 values as needed.
                        */
                    });
            }
        });
    })
}


export const openDialog = async (fullUrl: string, options: any = {}, callback?: (result: any) => void): Promise<void> => {
    const { height = 60, width = 30 } = options;
    let loginDialog: Office.Dialog;
    Office.context.ui.displayDialogAsync(fullUrl, { height, width }, function (result) {
        console.log("Dialog has initialized. Wiring up events");
        loginDialog = result.value;
        loginDialog.addEventHandler(Office.EventType.DialogMessageReceived, (event: {
            message: string;
            origin: string;
        }) => {

            loginDialog.close();
            if (callback) {
                callback(event.message);
            }
        });
    });
}

/**
 * 设置邮件主题
 * @param title 邮件主题
 */
export const setSubject = async (title: string): Promise<void> => {
    return new Promise<void>((resolve, reject) => {
        try {
            Office.context.mailbox.item.subject.setAsync(
                title,
                (asyncResult: Office.AsyncResult<void>) => {
                    if (asyncResult.status === Office.AsyncResultStatus.Failed) {
                        reject(new Error(asyncResult.error.message));
                        return;
                    }
                    resolve();
                }
            );
        } catch (error) {
            reject(error);
        }
    });
};

/**
 * 设置邮件正文
 * @param text 邮件正文内容
 * @param type 内容类型：'text' 为纯文本，'html' 为 HTML 格式
 */
export const setBody = async (text?: string, type: 'text' | 'html' = 'text'): Promise<void> => {
    return new Promise<void>((resolve, reject) => {
        // Identify the body type of the mail item.
        const item = Office.context.mailbox.item;
        item.body.getTypeAsync(async (asyncResult) => {
            if (asyncResult.status === Office.AsyncResultStatus.Failed) {
                reject(asyncResult.error.message);
                return;
            }

            // Insert data of the appropriate type into the body.
            if (asyncResult.value === Office.CoercionType.Html) {
                // Insert HTML into the body.
                const html = type === 'html' ? (text || '') : await buildHtml(text || '');
                item.body.setSelectedDataAsync(html, { coercionType: Office.CoercionType.Html },
                    (asyncResult) => {
                        if (asyncResult.status === Office.AsyncResultStatus.Failed) {
                            reject(asyncResult.error.message);
                            return;
                        }
                        resolve();
                    });
            }
            else {
                // Insert plain text into the body.
                item.body.setSelectedDataAsync(text, { coercionType: Office.CoercionType.Text, },
                    (asyncResult) => {
                        if (asyncResult.status === Office.AsyncResultStatus.Failed) {
                            reject(asyncResult.error.message);
                            return;
                        }
                        resolve();
                    });
            }
        });
    });
};

/**
 * 设置收件人
 * @param recipients 收件人数组
 */
export const setToRecipients = async (
    recipients: { displayName: string; emailAddress: string }[]
): Promise<void> => {
    return new Promise<void>((resolve, reject) => {
        try {
            const recipientArray = recipients.map(recipient => {
                return {
                    displayName: recipient.displayName,
                    emailAddress: recipient.emailAddress
                };
            });

            Office.context.mailbox.item.to.setAsync(
                recipientArray,
                (result: Office.AsyncResult<void>) => {
                    if (result.status === Office.AsyncResultStatus.Succeeded) {
                        resolve();
                    } else {
                        reject(result.error);
                    }
                }
            );
        } catch (error) {
            reject(error);
        }
    });
};

/**
 * 设置抄送收件人
 * @param recipients 抄送收件人数组
 */
export const setCCRecipients = async (
    recipients: { displayName: string; emailAddress: string }[]
): Promise<void> => {
    return new Promise<void>((resolve, reject) => {
        try {
            const recipientArray = recipients.map(recipient => {
                return {
                    displayName: recipient.displayName,
                    emailAddress: recipient.emailAddress
                };
            });

            Office.context.mailbox.item.cc.setAsync(
                recipientArray,
                (result: Office.AsyncResult<void>) => {
                    if (result.status === Office.AsyncResultStatus.Succeeded) {
                        resolve();
                    } else {
                        reject(result.error);
                    }
                }
            );
        } catch (error) {
            reject(error);
        }
    });
};

/**
 * 设置密送收件人
 * @param recipients 密送收件人数组
 */
export const setBCCRecipients = async (
    recipients: { displayName: string; emailAddress: string }[]
): Promise<void> => {
    return new Promise<void>((resolve, reject) => {
        try {
            const recipientArray = recipients.map(recipient => {
                return {
                    displayName: recipient.displayName,
                    emailAddress: recipient.emailAddress
                };
            });

            Office.context.mailbox.item.bcc.setAsync(
                recipientArray,
                (result: Office.AsyncResult<void>) => {
                    if (result.status === Office.AsyncResultStatus.Succeeded) {
                        resolve();
                    } else {
                        reject(result.error);
                    }
                }
            );
        } catch (error) {
            reject(error);
        }
    });
};

export const getMailWindowState = (): 'Read' | 'Compose' | 'Unknown' | '' => {
    if (Office.context.mailbox.item && Office.context.mailbox.item.getSelectedDataAsync) {
        return 'Compose'
    }
    return 'Read'
}

/**
 * 邮件历史记录类型
 */
export interface EmailHistoryItem {
    id: string;
    subject: string;
    from: {
        name: string;
        email: string;
    };
    to: Array<{
        name: string;
        email: string;
    }>;
    receivedDateTime: string;
    sentDateTime?: string;
    bodyPreview: string;
    hasAttachments: boolean;
    importance: string;
    isRead: boolean;
    conversationId: string;
}

/**
 * 获取用户最近几天的收发邮件历史
 * @param days 获取最近几天的邮件，默认为 7 天
 * @param maxResults 最多返回的邮件数量，默认为 50
 * @returns {Promise<{ received: EmailHistoryItem[], sent: EmailHistoryItem[] }>} 收件箱和已发送邮件的历史记录
 */
export const getRecentEmailHistory = async (
    days: number = 7,
    maxResults: number = 50
): Promise<{ received: EmailHistoryItem[], sent: EmailHistoryItem[] }> => {
    try {
        // 获取访问令牌
        const accessToken = await getGraphAccessToken();

        // 计算起始日期
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);
        const startDateISO = startDate.toISOString();

        // 获取收件箱邮件
        const receivedEmails = await fetchEmailsFromFolder(
            accessToken,
            'inbox',
            startDateISO,
            maxResults
        );

        // 获取已发送邮件
        const sentEmails = await fetchEmailsFromFolder(
            accessToken,
            'sentitems',
            startDateISO,
            maxResults
        );

        return {
            received: receivedEmails,
            sent: sentEmails
        };
    } catch (error) {
        console.error('获取邮件历史失败:', error);
        throw new Error(`获取邮件历史失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
};

/**
 * 从指定文件夹获取邮件
 * @param accessToken 访问令牌
 * @param folderName 文件夹名称 ('inbox' 或 'sentitems')
 * @param startDate 起始日期 (ISO 格式)
 * @param maxResults 最多返回的邮件数量
 * @returns {Promise<EmailHistoryItem[]>} 邮件列表
 */
async function fetchEmailsFromFolder(
    accessToken: string,
    folderName: 'inbox' | 'sentitems',
    startDate: string,
    maxResults: number
): Promise<EmailHistoryItem[]> {
    const graphEndpoint = `https://graph.microsoft.com/v1.0/me/mailFolders/${folderName}/messages`;

    // 构建查询参数
    const params = new URLSearchParams({
        $filter: `receivedDateTime ge ${startDate}`,
        $orderby: 'receivedDateTime desc',
        $top: maxResults.toString(),
        $select: 'id,subject,from,toRecipients,receivedDateTime,sentDateTime,bodyPreview,hasAttachments,importance,isRead,conversationId'
    });

    const response = await fetch(`${graphEndpoint}?${params.toString()}`, {
        method: 'GET',
        headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json'
        }
    });

    if (!response.ok) {
        throw new Error(`Graph API 请求失败: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();

    // 转换为统一格式
    return data.value.map((email: any) => ({
        id: email.id,
        subject: email.subject || '(无主题)',
        from: {
            name: email.from?.emailAddress?.name || '',
            email: email.from?.emailAddress?.address || ''
        },
        to: email.toRecipients?.map((recipient: any) => ({
            name: recipient.emailAddress?.name || '',
            email: recipient.emailAddress?.address || ''
        })) || [],
        receivedDateTime: email.receivedDateTime,
        sentDateTime: email.sentDateTime,
        bodyPreview: email.bodyPreview || '',
        hasAttachments: email.hasAttachments || false,
        importance: email.importance || 'normal',
        isRead: email.isRead || false,
        conversationId: email.conversationId || ''
    }));
}

/**
 * 获取指定邮件的完整内容
 * @param emailId 邮件 ID
 * @returns {Promise<string>} 邮件完整内容 (HTML 格式)
 */
export const getEmailFullContent = async (emailId: string): Promise<string> => {
    try {
        const accessToken = await getGraphAccessToken();

        const graphEndpoint = `https://graph.microsoft.com/v1.0/me/messages/${emailId}`;

        const response = await fetch(graphEndpoint, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                'Prefer': 'outlook.body-content-type="html"'
            }
        });

        if (!response.ok) {
            throw new Error(`获取邮件内容失败: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        return data.body?.content || '';
    } catch (error) {
        console.error('获取邮件完整内容失败:', error);
        throw new Error(`获取邮件完整内容失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
};

/**
 * 搜索邮件
 * @param keyword 搜索关键字
 * @param maxResults 最多返回数量，默认 50
 * @returns {Promise<EmailHistoryItem[]>} 搜索结果
 */
export const searchEmail = async (keyword: string, maxResults: number = 50): Promise<EmailHistoryItem[]> => {
    try {
        const accessToken = await getGraphAccessToken();
        const graphEndpoint = `https://graph.microsoft.com/v1.0/me/messages`;

        // 构建查询参数
        // 注意：使用了 $search 时，$filter 可能受限，且 $orderby 默认按相关性排序
        const params = new URLSearchParams({
            $search: `"${keyword}"`,
            $top: maxResults.toString(),
            $select: 'id,subject,from,toRecipients,receivedDateTime,sentDateTime,bodyPreview,hasAttachments,importance,isRead,conversationId'
        });

        const response = await fetch(`${graphEndpoint}?${params.toString()}`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            }
        });

        if (!response.ok) {
            throw new Error(`Graph API 搜索请求失败: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();

        // 转换为统一格式
        return data.value.map((email: any) => ({
            id: email.id,
            subject: email.subject || '(无主题)',
            from: {
                name: email.from?.emailAddress?.name || '',
                email: email.from?.emailAddress?.address || ''
            },
            to: email.toRecipients?.map((recipient: any) => ({
                name: recipient.emailAddress?.name || '',
                email: recipient.emailAddress?.address || ''
            })) || [],
            receivedDateTime: email.receivedDateTime,
            sentDateTime: email.sentDateTime,
            bodyPreview: email.bodyPreview || '',
            hasAttachments: email.hasAttachments || false,
            importance: email.importance || 'normal',
            isRead: email.isRead || false,
            conversationId: email.conversationId || ''
        }));
    } catch (error) {
        console.error('搜索邮件失败:', error);
        throw new Error(`搜索邮件失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
};

/**
 * 使用 Graph API 发送邮件
 * @param options 发送邮件配置选项
 * @returns {Promise<void>}
 */
export const sendEmail = async (options: {
    subject: string;
    body: string;
    bodyType?: 'text' | 'html';
    to: { displayName?: string, emailAddress: string }[];
    cc?: { displayName?: string, emailAddress: string }[];
    bcc?: { displayName?: string, emailAddress: string }[];
    saveToSentItems?: boolean;
}): Promise<void> => {
    try {
        const accessToken = await getGraphAccessToken();
        const graphEndpoint = `https://graph.microsoft.com/v1.0/me/sendMail`;

        // 构建 Graph API 期望的收件人格式
        const mapRecipients = (recipients?: { displayName?: string, emailAddress: string }[]) => {
            return recipients?.map(r => ({
                emailAddress: {
                    address: r.emailAddress,
                    name: r.displayName || ''
                }
            })) || [];
        };

        const mailData = {
            message: {
                subject: options.subject,
                body: {
                    contentType: options.bodyType === 'html' ? 'HTML' : 'Text',
                    content: options.body
                },
                toRecipients: mapRecipients(options.to),
                ccRecipients: mapRecipients(options.cc),
                bccRecipients: mapRecipients(options.bcc)
            },
            saveToSentItems: options.saveToSentItems !== false ? 'true' : 'false'
        };

        const response = await fetch(graphEndpoint, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(mailData)
        });

        if (!response.ok) {
            let errorMsg = response.statusText;
            try {
                const errorData = await response.json();
                if (errorData?.error?.message) {
                    errorMsg = errorData.error.message;
                }
            } catch (e) {
                // 忽略解析错误
            }
            throw new Error(`Graph API 发送邮件失败: ${response.status} ${errorMsg}`);
        }
    } catch (error) {
        console.error('发送邮件失败:', error);
        throw new Error(`发送邮件失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
};

