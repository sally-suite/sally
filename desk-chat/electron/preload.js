// electron/preload.js
const { contextBridge, ipcRenderer } = require('electron');

const platform = process.platform;

contextBridge.exposeInMainWorld('electronAPI', {
    platform,
    /**
     * Open a native folder selection dialog.
     * Returns the selected folder's absolute path, or null if cancelled.
     */
    selectFolder: async () => {
        try {
            const result = await ipcRenderer.invoke('dialog:selectFolder');
            return result;
        } catch (error) {
            console.error('Failed to select folder:', error);
            return null;
        }
    },
  selectFile: async (options) => {
        try {
            return await ipcRenderer.invoke('dialog:selectFile', options);
        } catch (error) {
            console.error('Failed to select file:', error);
            return null;
        }
    },
    /**
     * Open a URL in the system default browser instead of an Electron popup.
     * @param {string} url - The URL to open (must start with http:// or https://)
     */
    openExternal: async (url) => {
        try {
            await ipcRenderer.invoke('shell:openExternal', url);
        } catch (error) {
            console.error('Failed to open external URL:', error);
        }
    },
    /**
     * Open a local file/directory path in the system file manager.
     * @param {string} filePath - The absolute path to open
     */
    openPath: async (filePath) => {
        try {
            await ipcRenderer.invoke('shell:openPath', filePath);
        } catch (error) {
            console.error('Failed to open path:', error);
        }
    },
    /**
     * Parse PDF text in the Electron main process (pure Node.js, no Webpack issues).
     * @param {Uint8Array} buffer - The PDF file data
     * @returns {Promise<string>} The extracted text
     */
    parsePdf: async (buffer) => {
        try {
            const text = await ipcRenderer.invoke('pdf:parse', buffer);
            return text;
        } catch (error) {
            console.error('Failed to parse PDF:', error);
            return '';
        }
    },
    /**
     * Get the current app version.
     * @returns {Promise<string>} The app version string (e.g. '1.26.0')
     */
    getVersion: () => ipcRenderer.invoke('app:getVersion'),
    browser: {
        /**
         * Position the embedded Agent browser WebContentsView within the main window.
         * @param {{ sessionId: string, x: number, y: number, width: number, height: number, visible: boolean }} layout
         */
        setLayout: (layout) => ipcRenderer.invoke('browser:setLayout', layout),
        /** Load a URL in the embedded WebContentsView (same session as setLayout). */
        navigate: (payload) => ipcRenderer.invoke('browser:navigate', payload),
        getNavigationState: (payload) => ipcRenderer.invoke('browser:getNavigationState', payload),
        goBack: (payload) => ipcRenderer.invoke('browser:goBack', payload),
        goForward: (payload) => ipcRenderer.invoke('browser:goForward', payload),
        reload: (payload) => ipcRenderer.invoke('browser:reload', payload),
        getZoom: (payload) => ipcRenderer.invoke('browser:getZoom', payload),
        setZoom: (payload) => ipcRenderer.invoke('browser:setZoom', payload),
        hideAll: () => ipcRenderer.invoke('browser:hideAll'),
        hideSession: (payload) => ipcRenderer.invoke('browser:hideSession', payload),
        setHandoff: (payload) => ipcRenderer.invoke('browser:setHandoff', payload),
        getHandoff: (payload) => ipcRenderer.invoke('browser:getHandoff', payload),
    },
});

window.addEventListener('beforeunload', () => {
    ipcRenderer.send('browser:hide-all');
});
