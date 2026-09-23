import OpenAI from "openai";
import https from "https";

const configCache = new Map<string, OpenAI>();

/** 解析出 hostname（无协议头时按原样处理）。 */
function hostnameOf(baseUrl: string): string {
    try {
        return new URL(baseUrl).hostname;
    } catch {
        return baseUrl.replace(/^https?:\/\//, '').split('/')[0].split(':')[0];
    }
}

export const getOpenaiInstance = async (apiKey: string, baseUrl: string) => {
    const key = apiKey + baseUrl;
    if (configCache.has(key)) {
        return configCache.get(key);
    }

    const isHttps = baseUrl.startsWith('https:');
    const hostname = hostnameOf(baseUrl);
    // 内网 https 地址：常见为自签名证书，跳过 SSL 验证。
    // 必须同时满足 https 协议 —— http://localhost 等明文地址用 https.Agent
    // 会导致 "Protocol http: not supported" → Connection error。
    const isInternalHttps = isHttps && (
        hostname === 'localhost'
        || /^(127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname)
        || hostname === '[::1]'
    );
    // keep-alive 连接复用：SSE 高并发下避免每次请求重新建立 TLS 握手。
    // 注意：https.Agent 只能用于 https:// 请求 —— 若给 http:// 地址传入，
    // openai SDK 底层会抛 "Protocol http: not supported" 并被包装成
    // APIConnectionError: Connection error。因此非 https 地址一律不传 agent。
    const httpAgent = !isHttps
        ? undefined
        : isInternalHttps
            ? new https.Agent({ rejectUnauthorized: false, keepAlive: true, maxSockets: 200 })
            : new https.Agent({ keepAlive: true, maxSockets: 200 });

    const openai = new OpenAI({
        apiKey: apiKey,
        baseURL: baseUrl,
        timeout: 120000, // 120 seconds
        maxRetries: 0, // We handle retries ourselves in llm-client.ts
        httpAgent
    });
    // cache the config
    configCache.set(key, openai);
    return openai;
}