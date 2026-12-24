import { useMemo } from 'react';

/**
 * Whether the app runs in the macOS Electron desktop shell.
 * The main window uses titleBarStyle: 'hidden' + titleBarOverlay, so traffic lights
 * overlap the top-left of the page and the layout must reserve space. Windows and
 * browser builds return false.
 */
const useMacElectron = (): boolean => {
    return useMemo(() => {
        return (window as any).electronAPI?.platform === 'darwin';
    }, []);
};

export default useMacElectron;
