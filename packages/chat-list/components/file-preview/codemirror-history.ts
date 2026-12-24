import { undo, redo, type StateCommand } from '@codemirror/commands';
import type { EditorView } from '@codemirror/view';

/** Undo/redo via @codemirror/commands, with synthetic key fallback. */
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
