import OpenAI from "openai";
import https from "https";

const configCache = new Map<string, OpenAI>();

export const getOpenaiInstance = async (apiKey: string, baseUrl: string) => {
    const key = apiKey + baseUrl;
    if (configCache.has(key)) {
        return configCache.get(key);
    }

    // 判断是否为内网地址，内网自签名 HTTPS 跳过 SSL 证书验证
    const isInternal = baseUrl.includes('localhost')
        || /^https:\/\/(127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(baseUrl);
    const httpAgent = isInternal ? new https.Agent({ rejectUnauthorized: false }) : undefined;

    const openai = new OpenAI({
        apiKey: apiKey,
        baseURL: baseUrl,
        timeout: 120000, // 120 seconds
        maxRetries: 0, // We handle retries ourselves in llm-client.ts
        httpAgent,
        defaultHeaders: {
            "HTTP-Referer": process.env.DOMAIN_NAME || "https://sally-enterprise.local",
            "X-Title": process.env.SITE_NAME || "Sally Enterprise",
        }
    });
    // cache the config
    configCache.set(key, openai);
    return openai;
}