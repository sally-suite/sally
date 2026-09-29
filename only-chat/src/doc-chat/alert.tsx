/**
 * alert 子页面（webpack.desk.config.js 的 SubPages 独立入口，构建为 alert.html）。
 *
 * 用途：未选中文本时的提示弹窗。由 commands.ts 的 showSelectTextAlert() 以模态
 * PluginWindow 打开：alert.html?sallyAlert=<文案>&sallyAlertBtn=<按钮文案>。
 * 弹窗外框（尺寸/确认按钮）由 SDK 的 PluginWindow variation 提供，
 * 本页面只负责展示文案，点击外框按钮时由 plugin.button 回调关闭窗口。
 */

const params = new URLSearchParams(window.location.search);

const HTML_ESCAPES: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
};

function escapeHtml(s: string): string {
    return s.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c] || c);
}

/** 关闭 alert 子窗口：优先 CloseWindow(windowID)，再兜底 executeCommand("close")。 */
function closeAlertWindow(): void {
    const Asc: any = (window as any).Asc;
    const wid = params.get('windowID');
    try { if (wid && Asc?.plugin) Asc.plugin.executeMethod('CloseWindow', [wid]); } catch (e) { /* 忽略 */ }
    try { Asc?.plugin?.executeCommand('close', ''); } catch (e) { /* 忽略 */ }
}

function renderAlertText(): void {
    const message = escapeHtml(params.get('sallyAlert') || '');
    document.getElementById('loading')?.remove();
    const root = document.getElementById('root');
    if (!root) return;
    root.innerHTML = `
      <style>
        body { margin: 0; font-family: -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif; }
        .sally-alert-text { padding: 16px; font-size: 13px; line-height: 1.6; color: #444; white-space: pre-wrap; word-break: break-word; }
      </style>
      <div class="sally-alert-text">${message}</div>`;
}

// 模板 index.html 由插件框架加载（plugins.js），SDK 初始化完成时重复渲染是幂等的（innerHTML 覆盖）。
renderAlertText();

if ((window as any).Asc) {
    (window as any).Asc.plugin.init = function () {
        renderAlertText();
    };
    // 点击 PluginWindow 自带的确认按钮时关闭窗口
    (window as any).Asc.plugin.button = function () {
        closeAlertWindow();
    };
}


