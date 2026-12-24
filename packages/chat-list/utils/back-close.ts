/**
 * 返回键关闭弹层（移动端）。
 *
 * 背景：移动端弹层（侧边抽屉、通知 Sheet 等）打开时不占浏览器历史，
 * Android 返回键/手势在会话主路由（/ 或 /p/:id）上会直接退出 App，
 * 弹层不会被关闭（native-bridge.initHardwareBack 的既有策略）。
 *
 * 机制：弹层打开时压入一条同 URL 的 history state，栈与 history 条目 1:1：
 * - 系统返回（浏览器返回、原生侧 closeTopOverlay）→ popstate → 关闭栈顶弹层；
 * - 用户点遮罩/关闭按钮主动关闭 → 释放回调回收压入的 history 条目，
 *   用 suppress 计数吞掉回收时产生的 popstate。
 *
 * 弹层按 LIFO 顺序开/关即可保持栈与历史一致；乱序释放时跳过回收，
 * 残留条目由后续真实 popstate 逐步消化。
 */

type CloseCb = () => void;

const stack: CloseCb[] = [];
let suppress = 0;
let bound = false;

function ensurePopstateBound(): void {
    if (bound || typeof window === 'undefined') return;
    bound = true;
    window.addEventListener('popstate', () => {
        if (suppress > 0) {
            suppress -= 1;
            return;
        }
        const cb = stack.pop();
        if (cb) cb();
    });
}

/** 当前 history state 是否仍是本模块压入的哨兵条目。 */
function isSentinelCurrent(): boolean {
    if (typeof window === 'undefined') return false;
    const state = window.history.state as { __sallyBackClose?: boolean } | null;
    return !!state && state.__sallyBackClose === true;
}

/** 注册一个「返回关闭」回调并压入一条 history state；返回释放函数。 */
export function acquireBackClose(onClose: CloseCb): () => void {
    ensurePopstateBound();
    stack.push(onClose);
    try {
        window.history.pushState({ __sallyBackClose: true }, '');
    } catch {
        // 极端环境（file:// 等）pushState 失败：栈仍在，popstate 由路由历史兜底
    }
    let released = false;
    return () => {
        if (released) return;
        released = true;
        const idx = stack.lastIndexOf(onClose);
        if (idx >= 0) stack.splice(idx, 1);
        // 仅当自己是栈顶且当前 history 仍是哨兵条目时才回收。弹层关闭与
        // 路由跳转同帧发生时（如项目切换：关弹层 + navigateToProject），
        // 路由 pushState 已让当前条目不再是哨兵，此时 history.back() 会把
        // 刚完成的跳转弹回去 —— 必须跳过，残留条目由后续真实 popstate 消化。
        if (idx === stack.length && isSentinelCurrent()) {
            // 自己是栈顶：回收压入的 history 条目，吞掉这次回退产生的 popstate
            suppress += 1;
            try {
                window.history.back();
            } catch {
                // ignore
            }
        }
    };
}

/**
 * 供原生返回键监听调用：有弹层打开时关闭栈顶并回收 history 条目。
 * 返回是否关闭了一个弹层（false = 无弹层，调用方可继续原有路由/退出策略）。
 */
export function closeTopOverlay(): boolean {
    const cb = stack.pop();
    if (!cb) return false;
    if (isSentinelCurrent()) {
        suppress += 1;
        try {
            window.history.back();
        } catch {
            // ignore
        }
    }
    cb();
    return true;
}
