import { useCallback, useRef, useState } from 'react';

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
