import { undo, redo, type StateCommand } from '@codemirror/commands';
import type { EditorView } from '@codemirror/view';

/**
 * 在 CodeMirror 上执行撤销/重做。
 * 优先走 @codemirror/commands 的 undo/redo 命令；若命令未生效（返回 false 或抛错，
 * 例如运行时存在模块实例不一致导致 history field 不可见），降级为在编辑器 contentDOM
 * 上派发一次合成的 ⌘Z / ⇧⌘Z（Ctrl 平台为 Ctrl+Z / ⇧Ctrl+Z）键盘事件——与用户手动
 * 按快捷键走完全相同的 keymap 路径，保证行为一致。
 */
export function runCodeMirrorHistory(
    view: EditorView | null | undefined,
    side: 'undo' | 'redo',
): boolean {
    if (!view) {
        console.warn('[codemirror-history] editor view is not ready');
        return false;
    }
    const command: StateCommand = side === 'undo' ? undo : redo;
    let ok = false;
    try {
        ok = command(view);
    } catch (err) {
        console.warn('[codemirror-history] command threw:', err);
        ok = false;
    }
    if (ok) return true;

    // 降级：合成 keydown 走 keymap（与快捷键路径一致）。
    // 注意：KeyboardEventInit 不支持 keyCode，构造出的事件 keyCode 恒为 0，
    // 会导致 CodeMirror 的基础键回退匹配失败（⇧⌘Z 匹配不上 Shift-Mod-z），
    // 因此构造后必须补上 keyCode/which。
    console.warn('[codemirror-history] command did not apply, falling back to synthetic key event:', side);
    const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);
    const init: KeyboardEventInit = {
        key: side === 'undo' ? 'z' : 'Z',
        code: 'KeyZ',
        bubbles: true,
        cancelable: true,
        shiftKey: side === 'redo',
    };
    if (isMac) {
        init.metaKey = true;
    } else {
        init.ctrlKey = true;
    }
    const event = new KeyboardEvent('keydown', init);
    Object.defineProperty(event, 'keyCode', { get: () => 90 });
    Object.defineProperty(event, 'which', { get: () => 90 });
    view.contentDOM.dispatchEvent(event);
    return true;
}
