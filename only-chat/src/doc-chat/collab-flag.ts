/**
 * 协作模式能力开关 — 默认（关闭）实现，desk / web / cdn 等非企业构建共用。
 *
 * 多人协作为企业版专属：仅企业构建（webpack.enter.config.js / webpack.enter.dev.config.js，
 * resolve.extensions 将 .enter.ts 排在 .ts 之前）经 import "./collab-flag" 解析到
 * collab-flag.enter.ts，由服务端 onlyoffice_collaboration 开关控制；其余构建解析到本文件。
 */

export function isCollaborationEnabled(): boolean {
    return false;
}

export async function fetchCollaborationFlag(): Promise<boolean> {
    return false;
}
