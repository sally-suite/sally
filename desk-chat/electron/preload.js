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
     * Listen for update-available events from the main process.
     * @param {function} callback - Called with { currentVersion, latestVersion, downloadUrl, releaseNotes }
     * @returns {function} A cleanup function to remove the listener.
     */
    onUpdateAvailable: (callback) => {
        const handler = (_event, data) => callback(data);
        ipcRenderer.on('update-available', handler);
        return () => ipcRenderer.removeListener('update-available', handler);
    },
    /**
     * Notify the main process of a language change so version check uses the correct language.
     * @param {string} lang - Language code (e.g. 'en-US', 'zh-CN', 'ja')
     */
    setLanguage: (lang) => {
        ipcRenderer.send('set-language', lang);
    }
});
