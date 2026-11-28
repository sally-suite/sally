/**
 * Native 能力桥（单文件运行时探测）。
 *
 * 为什么不做 index.mobile.ts / index.desk.ts 三件套：
 * 本模块会被**共享**组件（如 nav-left/index.enter.tsx）import，一旦被解析不到就
 * 连带 enter/desk 构建挂掉；而三件套会让同一份逻辑在三个变体里各写一遍。
 * 这里改为运行期探测 `globalThis.Capacitor`：
 * - 在 Capacitor WebView 里走原生插件；
 * - 在浏览器（含 Chrome 移动仿真）里退化为标准 Web API。
 *
 * 重要约束：
 * 1. **绝不允许 static import `@capacitor/*`**。插件一律从
 *    `globalThis.Capacitor.Plugins.*` 取（Capacitor 运行时已把它们挂到 bridge 上），
 *    这样在没有安装依赖的 enter/desk 构建里也不会产生模块解析失败。
 * 2. **绝不引入 @capacitor/http**：它会全局 patch fetch，破坏
 *    `response.body.getReader()`，SSE 打字机效果会直接失效（docs §6.5 同源约束）。
 */

type AnyPlugins = Record<string, any> | undefined;

function capacitorPlugins(): AnyPlugins {
    return (globalThis as any)?.Capacitor?.Plugins;
}

/** 是否运行在 Capacitor 原生壳内 */
export function isNativeShell(): boolean {
    return !!(globalThis as any)?.Capacitor?.isNativePlatform?.();
}

/** 在系统浏览器 / 外部应用中打开链接（如企业端 /admin 后台） */
export async function openExternal(url: string): Promise<void> {
    if (!url) return;
    const Browser = capacitorPlugins()?.Browser;
    if (Browser?.openUrl) {
        await Browser.openUrl({ url });
        return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
}

/** 用系统「打开方式」唤起外部应用（文档、图片等） */
export async function openWith(url: string, mimeType?: string): Promise<void> {
    const Cap = (globalThis as any)?.Capacitor;
    const FileOpener = Cap?.Plugins?.FileOpener;
    if (FileOpener?.open) {
        await FileOpener.open({ filePath: url, contentType: mimeType });
        return;
    }
    await openExternal(url);
}

/** 系统分享面板 */
export async function share(options: { title?: string; text?: string; url?: string }): Promise<boolean> {
    const Share = capacitorPlugins()?.Share;
    if (Share?.share) {
        await Share.share({ title: options.title, text: options.text, url: options.url });
        return true;
    }
    const nav = navigator as any;
    if (typeof nav.share === 'function') {
        try {
            await nav.share({ title: options.title, text: options.text, url: options.url });
            return true;
        } catch (e) {
            return false;
        }
    }
    if (options.text || options.url) {
        await copy(options.url || options.text || '');
    }
    return false;
}

/** 复制到剪贴板 */
export async function copy(text: string): Promise<void> {
    const Clipboard = capacitorPlugins()?.Clipboard;
    if (Clipboard?.write) {
        await Clipboard.write({ string: text });
        return;
    }
    if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return;
    }
    // 非安全上下文（http://localhost 之外的 file:// 等）兜底
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
}

/**
 * 推送注册：把设备 token 交给调用方上报。
 * 本期不接真实推送服务（docs §八「本期不做」），因此在没有原生插件时直接返回空，
 * 调用方据此跳过上报，不会报错。
 */
export async function pushRegister(handler: (token: string) => Promise<void> | void): Promise<string> {
    const Push = capacitorPlugins()?.PushNotifications;
    if (!Push?.register) return '';
    await Push.register();
    const list = await Push.registered();
    const token = list?.registration?.pushToken || '';
    if (token) await handler(token);
    return token;
}
