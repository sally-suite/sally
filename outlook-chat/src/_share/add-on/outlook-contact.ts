import { Contact } from 'chat-list/types/api/email'
import { getGraphAccessToken } from './outlook-auth';

const GRAPH_BASE = 'https://graph.microsoft.com/v1.0/me';

/**
 * 将 Graph API 联系人对象映射为 Contact
 */
const mapContact = (item: any): Contact => ({
    id: item.id,
    displayName: item.displayName || '',
    emailAddresses: (item.emailAddresses || [])
        .map((email: any) => email.address)
        .filter(Boolean),
    mobilePhone: item.mobilePhone || undefined,
    jobTitle: item.jobTitle || undefined,
    companyName: item.companyName || undefined
});

/**
 * 获取联系人列表
 */
export const getContacts = async (maxResults: number = 50): Promise<Contact[]> => {
    try {
        const top = Math.max(1, Math.min(100, maxResults));
        const accessToken = await getGraphAccessToken();

        const params = new URLSearchParams({
            $top: String(top),
            $orderby: 'displayName'
        });

        const response = await fetch(`${GRAPH_BASE}/contacts?${params.toString()}`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            }
        });

        if (!response.ok) {
            throw new Error(`获取联系人失败: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        return (data.value || []).map(mapContact);
    } catch (error) {
        console.error('获取联系人失败:', error);
        throw new Error(`获取联系人失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
};

/**
 * 按关键字搜索联系人（用于 @ 指定联系人）
 * 支持按显示名称或邮箱搜索；如果关键字包含 @（即输入了邮箱地址），
 * 会额外使用 $filter 精确匹配邮箱地址
 */
export const searchContacts = async (keyword: string, maxResults: number = 20): Promise<Contact[]> => {
    try {
        const keywordTrimmed = (keyword || '').trim().replace(/^@+/, '');

        if (!keywordTrimmed) {
            throw new Error('搜索关键字不能为空');
        }

        const top = Math.max(1, Math.min(100, maxResults));
        const accessToken = await getGraphAccessToken();

        const headers: Record<string, string> = {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
            // Graph API 的 $search 查询需要 ConsistencyLevel: eventual
            'ConsistencyLevel': 'eventual'
        };

        // $search 匹配显示名称或邮箱地址
        const params = new URLSearchParams({
            $top: String(top),
            $search: `"displayName:${keywordTrimmed}" OR "emailAddresses:${keywordTrimmed}"`
        });

        const response = await fetch(`${GRAPH_BASE}/contacts?${params.toString()}`, {
            method: 'GET',
            headers
        });

        if (!response.ok) {
            throw new Error(`搜索联系人失败: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        const results: Contact[] = (data.value || []).map(mapContact);

        // 如果输入类似邮箱地址（包含 @），补充一次 startswith 过滤查询
        if (keywordTrimmed.includes('@')) {
            const filterParams = new URLSearchParams({
                $top: String(top),
                $filter: `emailAddresses/any(a:startswith(a/address,'${keywordTrimmed.replace(/'/g, "''")}'))`
            });

            const filterResponse = await fetch(`${GRAPH_BASE}/contacts?${filterParams.toString()}`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                }
            });

            if (filterResponse.ok) {
                const filterData = await filterResponse.json();
                const filtered: Contact[] = (filterData.value || []).map(mapContact);
                const seen = new Set(results.map((c) => c.id));
                for (const contact of filtered) {
                    if (!seen.has(contact.id)) {
                        results.push(contact);
                    }
                }
            }
        }

        // 排序后截断到 maxResults
        return results
            .sort((a, b) => a.displayName.localeCompare(b.displayName))
            .slice(0, top);
    } catch (error) {
        console.error('搜索联系人失败:', error);
        throw new Error(`搜索联系人失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
};

