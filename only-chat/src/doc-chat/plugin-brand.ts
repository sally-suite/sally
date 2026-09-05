/**
 * 插件品牌名（Brand Name）运行时解析。
 * ------------------------------------------------------------
 * 插件打包部署时（enterprise-chat/server/src/routes/onlyoffice-addin.ts）
 * 会把管理员配置的 site_name 写入 config.json 的 name / nameLocale.*，
 * 因此运行时直接读回同级的 config.json 即可拿到定制名称，
 * 无需在代码里硬编码 "Sally"。
 *
 * - 优先取 nameLocale[<编辑器语言>]（如 zh/en），取不到回退 name；
 * - 任何失败（config.json 不存在、网络错误、字段为空）都回退默认值，
 *   保证菜单仍然能创建。
 */

const DEFAULT_BRAND_NAME = "Sally";

let cachedName: string | null = null;

/** 从 OnlyOffice SDK 拿当前编辑器语言（如 "zh-CN" -> "zh"）。 */
function detectEditorLang(): string {
    try {
        const lang = (window as any).Asc?.plugin?.info?.lang || "en";
        return String(lang).split("-")[0].toLowerCase();
    } catch (e) {
        return "en";
    }
}

/**
 * 加载插件品牌名（带缓存）。在 plugin.init 中 await 一次即可，
 * 之后所有地方用 getPluginBrandName() 同步读取。
 */
export async function loadPluginBrandName(): Promise<string> {
    if (cachedName !== null) return cachedName;
    cachedName = DEFAULT_BRAND_NAME;
    try {
        // config.json 与 index.html 同级，相对路径即相对插件目录
        const res = await fetch("config.json", { cache: "no-store" });
        if (res.ok) {
            const json = await res.json();
            const lang = detectEditorLang();
            const name =
                (json && json.nameLocale && json.nameLocale[lang]) ||
                (json && json.name);
            if (typeof name === "string" && name.trim()) {
                cachedName = name.trim();
            }
        }
    } catch (e) {
        // eslint-disable-next-line no-console
        console.warn("[Sally] load config.json brand name failed, fallback to default:", e);
    }
    return cachedName;
}

/** 同步获取当前品牌名（未加载完成时返回默认值）。 */
export function getPluginBrandName(): string {
    return cachedName ?? DEFAULT_BRAND_NAME;
}
