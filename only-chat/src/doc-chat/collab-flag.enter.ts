/**
 * 协作模式能力开关 — 企业版（enter）构建变体。
 *
 * 仅企业构建经 webpack resolve.extensions（.enter.ts 优先于 .ts）解析到本文件；
 * 其他构建（desk / web / cdn）解析到默认关闭的 collab-flag.ts。
 *
 * 后台「OnlyOffice 集成」页可配置「启用多人协作模式」（onlyoffice_collaboration，
 * enterprise-chat server 透出于 /api/site/config 的 onlyOfficeCollaboration 与
 * /api/onlyoffice/session 的 collaboration）。插件 iframe 与应用同源
 * （index.html 由应用域名静态托管），所以直接相对路径 fetch 即可。
 *
 * 取值策略：默认开启（fail-open）；请求失败/超时按开启处理，仅记录日志。
 */

let collaborationEnabled = true;
let fetched = false;

export function isCollaborationEnabled(): boolean {
    return collaborationEnabled;
}

export async function fetchCollaborationFlag(timeoutMs = 2000): Promise<boolean> {
    if (fetched) return collaborationEnabled;
    fetched = true;
    try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), timeoutMs);
        const res = await fetch("/api/server-config", { signal: controller.signal });
        window.clearTimeout(timer);
        if (res.ok) {
            const body = await res.json();
            const data = body && (body.data ?? body);
            if (data && typeof data.onlyOfficeCollaboration === "boolean") {
                collaborationEnabled = data.onlyOfficeCollaboration;
            }
        }
    } catch (e) {
        // eslint-disable-next-line no-console
        console.warn("[Sally] fetch collaboration flag failed, defaulting to enabled:", e);
        collaborationEnabled = true;
    }
    // eslint-disable-next-line no-console
    console.log("[Sally] collaboration mode enabled:", collaborationEnabled);
    return collaborationEnabled;
}
