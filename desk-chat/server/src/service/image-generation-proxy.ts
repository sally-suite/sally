import { getEnterpriseSession } from './enterprise-auth';
import { resolveSource } from './sources';

const ENTERPRISE_IMAGE_TIMEOUT_MS = 120_000;

export interface EnterpriseImageTarget {
    baseUrl: string;
    token: string;
}

/**
 * Where the enterprise image fallback goes: the explicitly requested model
 * source (multi-enterprise: the source the selected LLM model belongs to),
 * otherwise the legacy default enterprise session.
 */
export async function resolveEnterpriseImageTarget(sourceId?: string): Promise<EnterpriseImageTarget | null> {
    // 本轮聊天模型本身就在本地/在线：生图只应使用本地模型，不跨到其它服务器。
    if (sourceId === 'local' || sourceId === 'sally') {
        return null;
    }
    if (sourceId) {
        const source = await resolveSource(sourceId);
        if (!source || source.kind !== 'enterprise' || !source.credential || !source.baseUrl) {
            return null;
        }
        return { baseUrl: source.baseUrl.replace(/\/+$/, ''), token: source.credential };
    }
    const session = await getEnterpriseSession();
    if (!session?.url || !session?.token) return null;
    return { baseUrl: session.url.replace(/\/+$/, ''), token: session.token };
}

/**
 * 本地无可用生图模型时回退到 enterprise 服务器的生图接口
 * （鉴权与模型解析都在服务端完成，模式同 wiki 的 callEnterpriseChatProxy）。
 * 返回 enterprise 的 { code, data, message } 信封，调用方按信封解包。
 */
export async function generateImagesViaEnterprise(body: any): Promise<any> {
    const target = await resolveEnterpriseImageTarget(body?.sourceId);
    if (!target) {
        throw new Error('No enterprise session — sign in under Settings → Remote server');
    }
    const { sourceId: _sourceId, ...payload } = body;
    const response = await fetch(`${target.baseUrl}/api/images/generations`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${target.token}`,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(ENTERPRISE_IMAGE_TIMEOUT_MS),
    });
    if (!response.ok) {
        const text = await response.text().catch(() => '');
        if (response.status === 401) {
            throw new Error('Enterprise session expired — sign in again under Settings → Remote server');
        }
        throw new Error(`Enterprise image generation ${response.status}: ${text.slice(0, 500)}`);
    }
    return response.json();
}
