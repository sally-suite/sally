import { MailFolder } from 'chat-list/types/api/email';
import { getGraphAccessToken } from "./outlook-auth";

/**
 * Get mail folders
 */
export const getMailFolders = async (): Promise<MailFolder[]> => {
    try {
        const accessToken = await getGraphAccessToken();
        const graphEndpoint = 'https://graph.microsoft.com/v1.0/me/mailFolders';

        const params = new URLSearchParams({
            $top: '100', // Retrieve up to 100 folders
        });

        const response = await fetch(`${graphEndpoint}?${params.toString()}`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            }
        });

        if (!response.ok) {
            throw new Error(`Failed to get mail folders: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        return data.value.map((folder: any) => ({
            id: folder.id,
            displayName: folder.displayName,
            parentFolderId: folder.parentFolderId,
            childFolderCount: folder.childFolderCount,
            unreadItemCount: folder.unreadItemCount,
            totalItemCount: folder.totalItemCount
        }));
    } catch (error) {
        console.error('Failed to get mail folders:', error);
        throw new Error(`Failed to get mail folders: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
};

/**
 * Move email to folder
 */
export const moveEmail = async (emailId: string, folderId: string): Promise<void> => {
    try {
        const accessToken = await getGraphAccessToken();
        const graphEndpoint = `https://graph.microsoft.com/v1.0/me/messages/${emailId}/move`;

        const response = await fetch(graphEndpoint, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                destinationId: folderId
            })
        });

        if (!response.ok) {
            throw new Error(`Failed to move email: ${response.status} ${response.statusText}`);
        }
    } catch (error) {
        console.error('Failed to move email:', error);
        throw new Error(`Failed to move email: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
};

/**
 * Create mail folder
 */
export const createMailFolder = async (
    displayName: string,
    parentFolderId?: string
): Promise<MailFolder> => {
    try {
        // 验证文件夹名称
        if (!displayName || displayName.trim() === '') {
            throw new Error('文件夹名称不能为空');
        }

        if (displayName.length > 255) {
            throw new Error('文件夹名称不能超过255个字符');
        }

        const invalidChars = /[\\/:*?"<>|]/;
        if (invalidChars.test(displayName)) {
            throw new Error('文件夹名称包含非法字符');
        }

        const accessToken = await getGraphAccessToken();

        // 根据是否指定父文件夹选择endpoint
        const graphEndpoint = parentFolderId
            ? `https://graph.microsoft.com/v1.0/me/mailFolders/${parentFolderId}/childFolders`
            : 'https://graph.microsoft.com/v1.0/me/mailFolders';

        const response = await fetch(graphEndpoint, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                displayName: displayName.trim()
            })
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));

            if (response.status === 409) {
                throw new Error(`文件夹 "${displayName}" 已存在`);
            }

            throw new Error(
                `Failed to create mail folder: ${response.status} ${errorData.error?.message || response.statusText
                }`
            );
        }

        const folder = await response.json();
        return {
            id: folder.id,
            displayName: folder.displayName,
            parentFolderId: folder.parentFolderId,
            childFolderCount: folder.childFolderCount,
            unreadItemCount: folder.unreadItemCount,
            totalItemCount: folder.totalItemCount
        };
    } catch (error) {
        console.error('Failed to create mail folder:', error);
        throw error; // 直接抛出原始错误,保留错误信息
    }
};