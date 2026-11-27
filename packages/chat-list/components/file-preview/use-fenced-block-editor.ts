import { useCallback, useRef, useState } from 'react';

/** TipTap 围栏块：防止关闭弹窗后点击穿透再次打开。 */
export function useFencedBlockEditor() {
    const [editing, setEditing] = useState(false);
    const suppressOpenUntilRef = useRef(0);

    const closeEditor = useCallback(() => {
        suppressOpenUntilRef.current = Date.now() + 450;
        setEditing(false);
    }, []);

    const openEditor = useCallback(() => {
        if (Date.now() < suppressOpenUntilRef.current || editing) return;
        setEditing(true);
    }, [editing]);

    return { editing, closeEditor, openEditor };
}