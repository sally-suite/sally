import { Providers, HeaderPassthrough } from '../constants/llm-model';

/**
 * 根据 provider 配置的 extraHeaders 白名单，从请求 body 中提取字段构建目标 API 的自定义 header
 * header 名只来自服务端 Providers 配置，前端仅能提供值，防止 header 注入
 */
export function buildPassthroughHeaders(
    providerId: string | undefined,
    body: Record<string, any>
): Record<string, string> {
    if (!providerId) return {};
    const provider = Providers.find((p) => p.id === providerId);
    if (!provider?.extraHeaders?.length) return {};

    const headers: Record<string, string> = {};
    for (const { from, to } of provider.extraHeaders as HeaderPassthrough[]) {
        const value = body?.[from];
        if (value !== undefined && value !== null && value !== '') {
            headers[to] = String(value);
        }
    }
    return headers;
}