import { useMemo } from 'react';

/**
 * 是否运行在 macOS 的 Electron 桌面端。
 * 主窗口使用 titleBarStyle: 'hidden' + titleBarOverlay，
 * macOS 的红绿灯按钮会悬浮在页面左上角，前端需要为其留出空间。
 * Windows（原生标题栏）和浏览器环境返回 false，布局不受影响。
 */
const useMacElectron = (): boolean => {
    return useMemo(() => {
        return (window as any).electronAPI?.platform === 'darwin';
    }, []);
};

export default useMacElectron;
