import { useEffect, useRef } from 'react';
import { acquireBackClose } from 'chat-list/utils/back-close';

/**
 * 弹层打开期间把「系统返回」（Android 返回键/手势、浏览器返回）接住并关闭弹层。
 *
 * 用法：useBackClose(open, () => setOpen(false));
 * 原理见 utils/back-close.ts：打开时压一条 history state，
 * popstate 关闭；用户主动关闭时自动回收该条目。
 */
export function useBackClose(active: boolean, onClose: () => void): void {
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useEffect(() => {
        if (!active) return;
        return acquireBackClose(() => onCloseRef.current());
    }, [active]);
}
