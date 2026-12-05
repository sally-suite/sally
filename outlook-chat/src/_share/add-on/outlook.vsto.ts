import { ITableOption } from "chat-list/types/api/sheet";
import { buildHtml, sleep } from "chat-list/utils";
import { getOutlookHost } from './utils';
import { insertHtml, insertMarkdown } from "./mark-katex";
import { AttachmentResult, EmailHistoryItem } from 'chat-list/types/api/email'
import { parseDocument } from "chat-list/utils/file";


export const insertText = async (text: string, options: {
    type?: 'text' | 'html' | 'title' | 'paragraph',
    position?: string
} = {
        type: 'html',
        position: 'After'
    }): Promise<void> => {
    const { type = 'html', position } = options;
    console.log('insetText', text, position);
    if (type == 'html') {
        await insertHtml(text);
    } else {
        await insertMarkdown(text)
    }
}

export const insertImage = async (base64: string, width?: number, height?: number, altTitle?: string, altDescription?: string) => {
    return Promise.resolve()
}

export const insertTable = async (values: string[][], options: ITableOption) => {
    const outlook = getOutlookHost();
    outlook.insertTable(JSON.stringify(values));
};


export const getSelectedText = async (): Promise<string> => {
    const outlook = getOutlookHost();
    const result = outlook.getSelectedText();
    return result;
}


export const getDocumentContent = async () => {
    const outlook = getOutlookHost();
    const result = outlook.getDocumentContent();
    return result;
}

const getSelectedTextAndType = async () => {
    let text = await getSelectedText();
    if (!text) {
        text = await getDocumentContent();
    }
    return {
        text,
        type: 'text'
    }
}

let timer: any;
const loopSelectedText = (callback: (text: string, type: 'text' | 'email') => void) => {
    timer = setTimeout(async () => {
        const result = await getSelectedTextAndType();

        if (result) {
            const { text, type } = result;
            if (callback) {
                callback(text, type as any);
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

export function runScript(code: string) {
    eval(`(${code})()`);
}


export const insertTitle = (subject: string) => {
    const outlook = getOutlookHost();
    outlook.setSubject(subject);
}

export const insertParagraph = (body?: string) => {

}


export const openDialog = async (fullUrl: string, options: any = {}, callback?: (result: any) => void): Promise<void> => {
    const { height = 60, width = 30 } = options;

}

/**
 * 设置邮件主题
 * @param title 邮件主题
 */
export const setSubject = async (title: string): Promise<void> => {
    const outlook = getOutlookHost();
    outlook.setSubject(title);
};

/**
 * 设置邮件正文
 * @param text 邮件正文内容
 * @param type 内容类型：'text' 为纯文本，'html' 为 HTML 格式
 */
export const setBody = async (text?: string, type: 'text' | 'html' = 'text'): Promise<void> => {
    if (!text) {
        return;
    }
    const outlook = getOutlookHost();
    const html = type === 'html' ? text : await buildHtml(text);
    outlook.setBody(html, 'html');
};

/**
 * 设置收件人
 * @param recipients 收件人数组
 */
export const setToRecipients = async (
    recipients: { displayName: string; emailAddress: string }[]
): Promise<void> => {
    const outlook = getOutlookHost();
    console.log(recipients);

    outlook.setToRecipients(JSON.stringify(recipients));
};

/**
 * 设置抄送收件人
 * @param recipients 抄送收件人数组
 */
export const setCCRecipients = async (
    recipients: { displayName: string; emailAddress: string }[]
): Promise<void> => {
    const outlook = getOutlookHost();
    outlook.setCCRecipients(JSON.stringify(recipients));
};

/**
 * 设置密送收件人
 * @param recipients 密送收件人数组
 */
export const setBCCRecipients = async (
    recipients: { displayName: string; emailAddress: string }[]
): Promise<void> => {
    const outlook = getOutlookHost();
    outlook.setBCCRecipients(JSON.stringify(recipients));
};


export const getMailWindowState = (): 'Read' | 'Compose' | 'Unknown' | '' => {
    const outlook = getOutlookHost();
    const state = outlook.getMailWindowState();
    return state;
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

/**
 * 读取所有文本类型的附件
 * @returns {Promise<AttachmentResult[]>} 附件名称和内容数组
 */
export async function getAttachments(): Promise<AttachmentResult[]> {
    const outlook = getOutlookHost();
    const list = await outlook.getAttachmentList();
    const result = [];
    for (let i = 0; i < list.length; i++) {
        const name = list[i];
        const base64 = await outlook.getAttachmentContent(name);
        if (base64) {
            const content = await parseAttachmentContent(base64, name);
            result.push({
                name,
                content
            })
        }
        await sleep(100);
    }
    return result;
}

/**
 * 获取最近N天的历史邮件（包含收件箱和已发送）
 * @param days 查询天数，默认7天
 * @param maxResults 最大结果数，-1表示无限制
 * @returns Promise<EmailHistoryResult> 包含收件箱和已发送邮件的历史记录
 */
export async function getRecentEmailHistory(
    days?: number,
    maxResults?: number
): Promise<{
    received: any[];
    sent: any[];
}> {
    const outlook = getOutlookHost();
    const resultJson = await outlook.getRecentEmailHistory(days || 7, maxResults || -1);
    const result = JSON.parse(resultJson);
    return result;
}

/**
 * 获取邮件完整内容
 * @param emailId 邮件ID（EntryID）
 * @returns Promise<string> 邮件完整内容
 */
export async function getEmailFullContent(emailId: string): Promise<string> {
    const outlook = getOutlookHost();
    const content = await outlook.getEmailFullContent(emailId);
    return content || '';
}

/**
 * 搜索邮件
 * @param keyword 搜索关键字
 * @param maxResults 最多返回数量，默认 50
 * @returns {Promise<EmailHistoryItem[]>} 搜索结果
 */
export const searchEmail = async (keyword: string, maxResults: number = 50): Promise<EmailHistoryItem[]> => {
    const outlook = getOutlookHost();
    // 检查接口是否存在
    if (!outlook.searchEmail) {
        throw new Error('The search interface is not available. Your version may be outdated. Please upgrade to the latest version.');
    }
    const resultJson = await outlook.searchEmail(keyword, maxResults);
    const result = JSON.parse(resultJson);
    return result;
};

/**
 * 使用 Outlook VSTO 发送邮件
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
    const outlook = getOutlookHost();

    // 检查接口是否存在
    if (!outlook.sendEmail) {
        throw new Error('The sendEmail interface is not available. Your version may be outdated. Please upgrade to the latest version.');
    }

    try {
        // 调用 VSTO 接口发送邮件
        outlook.sendEmail(JSON.stringify(options));
    } catch (error) {
        console.error('发送邮件失败:', error);
        throw new Error(`发送邮件失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
};