import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import { IS_MOBILE_BUILD } from 'chat-list/utils/mobile-build';

/**
 * 把站点相对路径（如 '/logo.png'）解析成绝对 URL。
 *
 * 只有移动端构建需要：Capacitor WebView 的页面源是 capacitor://localhost
 * （Android 上是 https://localhost），没有同源后端，'/' 开头的站点资源
 * （logo、上传图片等）会打到 WebView 自身 404 —— 这些资源由企业端服务器
 * 的 public 目录提供，必须补上当前激活企业端的地址。
 *
 * IS_MOBILE_BUILD 是 DefinePlugin 构建期常量：web / desk / office 构建
 * 里恒为 false，此函数原样透传，保持同源相对路径不变，零回归。
 */
export function resolveSiteAssetUrl(url: string): string {
    const trimmed = (url || '').trim();
    if (!trimmed || !IS_MOBILE_BUILD || !SHEET_CHAT_SITE) return trimmed;
    // 已是绝对地址 / data URL / blob URL 的不再处理
    if (/^(https?:|data:|blob:)/i.test(trimmed)) return trimmed;
    if (trimmed.startsWith('/')) return `${SHEET_CHAT_SITE}${trimmed}`;
    return trimmed;
}
