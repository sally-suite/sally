

export const Providers: Provider[] = [
    {
        id: 'openai',
        name: 'OpenAI',
        baseUrl: 'https://api.openai.com/v1',
        siteUrl: 'https://openai.com/'
    },
    {
        id: 'openrouter',
        name: 'OpenRouter',
        baseUrl: 'https://openrouter.ai/api/v1',
        siteUrl: 'https://openrouter.ai/'
    },
    {
        id: 'siliconflow',
        name: 'SiliconFlow',
        baseUrl: 'https://api.siliconflow.cn/v1',
        siteUrl: 'https://www.siliconflow.cn/'
    },
    {
        id: 'deepseek',
        name: 'DeepSeek',
        baseUrl: 'https://api.deepseek.com',
        siteUrl: 'https://platform.deepseek.com/',
    },
    {
        id: 'mistral',
        name: 'Mistral',
        baseUrl: 'https://api.mistral.ai/v1',
        siteUrl: 'https://mistral.ai/',
    },
    {
        id: 'zhipu',
        name: 'Zhipu AI (智谱)',
        baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
        siteUrl: 'https://open.bigmodel.cn/',
    },
    {
        id: 'zai',
        name: 'ZAI',
        baseUrl: 'https://api.z.ai/api/coding/paas/v4',
        siteUrl: 'https://z.ai/manage-apikey/apikey-list',
    },
    {
        id: 'minimax',
        name: 'MinMax',
        baseUrl: 'https://api.minimax.io/v1',
        siteUrl: 'https://platform.minimax.io/',
        //MiniMax-M2.5 MiniMax-M2.5-highspeed MiniMax-M2.1 MiniMax-M2.1-highspeed MiniMax-M2
        models: [
            {
                id: 'MiniMax-M2.5',
                name: 'MiniMax-M2.5',
            },
            {
                id: 'MiniMax-M2.5-highspeed',
                name: 'MiniMax-M2.5-highspeed',
            },
            {
                id: 'MiniMax-M2.1',
                name: 'MiniMax-M2.1',
            },
            {
                id: 'MiniMax-M2.1-highspeed',
                name: 'MiniMax-M2.1-highspeed',
            },
            {
                id: 'MiniMax-M2',
                name: 'MiniMax-M2',
            }
        ]
    },
    {
        id: 'moonshot',
        name: 'Moonshot AI (月之暗面)',
        baseUrl: 'https://api.moonshot.cn/v1',
        siteUrl: 'https://www.moonshot.cn/',
    },
    {
        id: 'aliyun',
        name: 'Aliyun',
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        siteUrl: 'https://bailian.console.aliyun.com/',
    },
    // {
    //     id: 'xiaomi',
    //     name: 'XiaoMi',
    //     baseUrl: 'https://api.xiaomimimo.com/v1',
    //     siteUrl: 'https://platform.xiaomimimo.com/',
    // },
    {
        id: 'ollama',
        name: 'Ollama',
        baseUrl: 'http://127.0.0.1:11434/v1',
        siteUrl: '',
    },
    {
        id: 'opencode-go',
        name: 'OpenCode Go',
        baseUrl: 'https://opencode.ai/zen/go/v1',
        siteUrl: 'https://opencode.ai/',
        // 透传前端字段到目标 API 的自定义 header
        extraHeaders: [{ from: 'sessionId', to: 'x-opencode-session' }],
    },
]

export interface Provider {
    id: string
    name: string
    baseUrl: string
    apiKey?: string
    siteUrl: string
    models?: Model[]
    /**
     * 前端字段 → 目标 API header 的透传映射（白名单机制）
     * header 名只来自服务端配置，前端仅能提供值，防止 header 注入
     */
    extraHeaders?: HeaderPassthrough[]
}

export interface HeaderPassthrough {
    /** 前端请求 body 中的字段名，如 'sessionId' */
    from: string
    /** 发往目标 API 的 header 名，如 'x-opencode-session' */
    to: string
}

export interface Model {
    id: string
    name: string
    providerId?: string
    enabled?: boolean
    baseUrl?: string
    apiKey?: string
}
