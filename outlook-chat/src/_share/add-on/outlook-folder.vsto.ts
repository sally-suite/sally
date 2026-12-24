import { MailFolder } from 'chat-list/types/api/email';
import { getOutlookHost } from './utils';


/**
 * 获取邮件文件夹列表
 * @returns Promise<MailFolder[]> 邮件文件夹数组
 */
export async function getMailFolders(): Promise<MailFolder[]> {
    const outlook = getOutlookHost();
    
    // 检查接口是否存在
    if (!outlook.getMailFolders) {
        throw new Error('The mail folder operation interface is not available. Your version may be outdated. Please upgrade to the latest version.');
    }
    
    const resultJson = await outlook.getMailFolders();
    const result = JSON.parse(resultJson);
    return result;
}

/**
 * 移动邮件到指定文件夹
 * @param emailId 邮件ID（EntryID）
 * @param folderId 目标文件夹ID
 * @returns Promise<void> 
 */
export async function moveEmail(
    emailId: string,
    folderId: string
): Promise<void> {
    const outlook = getOutlookHost();
    
    // 检查接口是否存在
    if (!outlook.moveEmail) {
        throw new Error('The move email interface is not available. Your version may be outdated. Please upgrade to the latest version.');
    }
    
    await outlook.moveEmail(emailId, folderId);
}

/**
 * 创建邮件文件夹
 * @param displayName 文件夹显示名称
 * @returns Promise<{ id: string; displayName: string }> 创建的文件夹信息
 */
export async function createMailFolder(
    displayName: string
): Promise<{
    id: string;
    displayName: string;
}> {
    const outlook = getOutlookHost();
    
    // 检查接口是否存在
    if (!outlook.createMailFolder) {
        throw new Error('The create mail folder interface is not available. Your version may be outdated. Please upgrade to the latest version.');
    }
    
    const resultJson = await outlook.createMailFolder(displayName);
    const result = JSON.parse(resultJson);
    return result;
}
