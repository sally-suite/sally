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

/** Blob → 不带 data: 前缀的 base64 字符串（Filesystem.writeFile 的 data 格式） */
function blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const result = String(reader.result || '');
            const idx = result.indexOf(',');
            resolve(idx >= 0 ? result.slice(idx + 1) : result);
        };
        reader.onerror = () => reject(reader.error || new Error('readAsDataURL failed'));
        reader.readAsDataURL(blob);
    });
}

/**
 * 移动端保存文件：把字节写入原生缓存目录后拉起系统分享面板
 * （用户可「保存到文件/下载」、用其他应用打开或转发）。
 *
 * 为什么不走 <a download>：Capacitor WebView 没有下载管理器，
 * blob URL 的模拟下载链接点击后不会有任何反应。
 *
 * 仅 Capacitor 原生壳内可用；ok=false 表示环境不支持或落盘失败（error 带原因），
 * 调用方回退标准 Web 下载（<a download>）。用户取消分享面板视为已处理。
 */
export async function saveOrShareFile(
    blob: Blob,
    fileName: string,
): Promise<{ ok: boolean; error?: string }> {
    const Filesystem = capacitorPlugins()?.Filesystem;
    if (!Filesystem?.writeFile) {
        return { ok: false, error: 'Filesystem plugin unavailable' };
    }
    if (!blob) {
        return { ok: false, error: 'empty blob' };
    }
    let uri: string | undefined;
    try {
        const data = await blobToBase64(blob);
        const result = await Filesystem.writeFile({
            path: fileName,
            data,
            // Android 端 getDirectory() 的 switch 只认全大写枚举（'CACHE'/'DATA'/'EXTERNAL'...），
            // 传官方 JS 枚举风格的 'Cache' 会得到 INVALID_DIR
            directory: 'CACHE',
            recursive: true,
        });
        uri = result?.uri;
    } catch (e: any) {
        console.warn('[native-bridge] writeFile failed:', e);
        return { ok: false, error: e?.message || String(e) };
    }
    if (!uri) {
        return { ok: false, error: 'writeFile returned no uri' };
    }
    const Share = capacitorPlugins()?.Share;
    if (Share?.share) {
        try {
            await Share.share({ title: fileName, files: [uri] });
        } catch (e) {
            // 用户取消分享面板（或无可用接收方）不算失败：文件已落盘
            console.warn('[native-bridge] share file dismissed:', e);
        }
    }
    return { ok: true };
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
 * Android 硬件返回键兜底（仅原生壳内生效）。
 *
 * 为什么必须由 JS 接管：Capacitor 6 的 App 插件在加载时无条件注册了一个
 * OnBackPressedCallback，把系统返回键事件整体消费掉：
 * - 没有 backButton 监听器时，它只在 WebView 可后退时 goBack()，
 *   不可后退时**什么都不做** → 主界面按返回键 App 永远不退出；
 * - 只有注册了监听器，事件才会转交给 JS 自行决策。
 *
 * 决策规则：聊天主界面（#/ 或 #/p/:id）按返回键退出 App；
 * 其它二级页面（技能、文件、编辑器等）先返回上一页。
 */
export function initHardwareBack(): void {
    const App = capacitorPlugins()?.App;
    if (!isNativeShell() || !App?.addListener) return;
    const flag = globalThis as any;
    if (flag.__sallyHardwareBackBound) return;
    flag.__sallyHardwareBackBound = true;

    const isChatRoot = () => {
        const hash = window.location.hash.replace(/^#/, '') || '/';
        return hash === '/' || /^\/p\/[^/]+\/?$/.test(hash);
    };

    App.addListener('backButton', ({ canGoBack }: { canGoBack: boolean }) => {
        if (!isChatRoot() && canGoBack) {
            window.history.back();
            return;
        }
        App.exitApp?.();
    });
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
