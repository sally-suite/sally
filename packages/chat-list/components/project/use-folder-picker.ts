import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';

/**
 * Shared folder-path picker for local project creation.
 *
 * Prefers Electron's native `selectFolder` dialog (desk build); falls back to a
 * hidden `webkitdirectory` input (browser/enterprise builds, where the folder
 * branch is never shown anyway).
 */
export function useFolderPicker() {
    const [path, setPath] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);

    // Fallback handler for webkitdirectory input
    const onWebkitSelected = (e: ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (files && files.length > 0) {
            const firstFile = files[0] as File & { webkitRelativePath?: string };
            if (firstFile.webkitRelativePath) {
                const folderName = firstFile.webkitRelativePath.split('/')[0];
                setPath(folderName);
            }
            if (inputRef.current) {
                inputRef.current.value = '';
            }
        }
    };

    // Handle native folder selection via Electron IPC
    const browse = async () => {
        const electronAPI = (window as any).electronAPI;
        if (electronAPI?.selectFolder) {
            const folderPath = await electronAPI.selectFolder();
            if (folderPath) {
                setPath(folderPath);
            }
        } else if (inputRef.current) {
            inputRef.current.click();
        }
    };

    return { path, setPath, inputRef, browse, onWebkitSelected };
}
