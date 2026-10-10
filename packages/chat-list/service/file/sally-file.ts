import { IFileService, FileMetadata, FileEntry, ReadOptions, WriteOptions, ListOptions } from './types';
import api from '@api/index';

/**
 * A service that reads/writes files in the ~/.Sally directory via the backend API.
 * This does NOT use projectId — it operates directly on the user's home directory.
 *
 * @param scope - Optional subdirectory scope (e.g. 'skills', 'memories').
 *                When set, all paths are automatically prefixed with '{scope}'
 *                (no leading "/"). The root '/' path lists contents of ~/.Sally/{scope}/.
 *                Returned paths look like "skills/subdir/file.md" — workspace-relative,
 *                resolvable by the agent-loop file tools as-is.
 */
export class SallyFileService implements IFileService {
    private scope: string;

    constructor(scope?: string) {
        this.scope = scope ? scope.replace(/^\/+|\/+$/g, '') : '';
    }

    /** Wrap a user-facing path to include the scope prefix (no leading "/"). */
    private scopedPath(path: string): string {
        if (!this.scope) return path;
        // If it's an absolute filesystem path returned by the server, don't modify.
        // Support both Unix (/Users/xxx/.Sally/) and Windows (C:\Users\xxx\.Sally\) paths,
        // and any absolute path that already contains the scope segment (e.g. servers
        // rooted at a data dir other than ~/.Sally).
        if (path.includes('/.Sally/') || path.includes('\\.Sally\\')) return path;
        // Windows absolute path (e.g. C:\Users\...), return as-is.
        if (/^[A-Za-z]:[\\/]/.test(path)) return path;
        // Normalize backslashes to forward slashes first — the server may have
        // returned Windows-style paths (e.g. "skills\dir"), which would otherwise
        // fail the scope-prefix check below and get double-prefixed.
        const clean = path === '/' ? '' : path.replace(/^\/+/, '');
        const normalized = clean.replace(/\\/g, '/');
        if (!normalized) return this.scope;
        // If the path already starts with the scope, don't double-prefix.
        // The server returns paths relative to ~/.Sally (e.g. "skills/subdir/file.md").
        // FileTreeView will pass those paths back to us when loading children.
        if (normalized === this.scope || normalized.startsWith(`${this.scope}/`)) return normalized;
        return `${this.scope}/${normalized}`;
    }

    async exists(path: string): Promise<boolean> {
        const res = await api.sallyFileExists({ filePath: this.scopedPath(path) });
        return res?.exists ?? false;
    }

    async readText(path: string, options?: ReadOptions): Promise<string> {
        const res = await api.sallyFileRead({
            filePath: this.scopedPath(path),
            encoding: options?.encoding || 'utf-8'
        });
        return res?.content ?? '';
    }

    async readBinary(path: string): Promise<Uint8Array> {
        const res = await api.sallyFileRead({
            filePath: this.scopedPath(path),
            encoding: 'base64'
        });
        const base64 = res?.content ?? '';
        const binaryStr = atob(base64);
        const bytes = new Uint8Array(binaryStr.length);
        for (let i = 0; i < binaryStr.length; i++) {
            bytes[i] = binaryStr.charCodeAt(i);
        }
        return bytes;
    }

    async readBlob(path: string): Promise<Blob> {
        const base64 = await this.readText(path, { encoding: 'base64' });
        const binaryStr = atob(base64);
        const bytes = new Uint8Array(binaryStr.length);
        for (let i = 0; i < binaryStr.length; i++) {
            bytes[i] = binaryStr.charCodeAt(i);
        }
        return new Blob([bytes]);
    }

    async writeText(path: string, content: string, options?: WriteOptions): Promise<void> {
        await api.sallyFileWrite({
            filePath: this.scopedPath(path),
            content,
            encoding: options?.encoding || 'utf-8'
        });
    }

    async writeBinary(path: string, content: Uint8Array | Blob, options?: WriteOptions): Promise<void> {
        let base64: string;
        if (content instanceof Blob) {
            const buffer = await content.arrayBuffer();
            const bytes = new Uint8Array(buffer);
            base64 = btoa(String.fromCharCode(...bytes));
        } else {
            base64 = btoa(String.fromCharCode(...content));
        }
        await api.sallyFileWrite({
            filePath: this.scopedPath(path),
            content: base64,
            encoding: 'base64'
        });
    }

    async deleteFile(path: string): Promise<void> {
        await api.sallyFileDelete({ filePath: this.scopedPath(path) });
    }

    async stat(path: string): Promise<FileMetadata> {
        const res = await api.sallyFileExists({ filePath: this.scopedPath(path) });
        if (!res?.exists) {
            throw new Error(`File not found: ${path}`);
        }
        // sally-file API doesn't have a stat endpoint; return minimal metadata
        return {
            name: path.split('/').pop() || '',
            path,
            size: 0,
            lastModified: 0,
            isDirectory: false,
        };
    }

    async readDir(path: string, options?: ListOptions): Promise<FileEntry[]> {
        const res = await api.sallyFileList({
            dirPath: this.scopedPath(path),
            recursive: options?.recursive ?? false
        });
        return res?.entries ?? [];
    }

    async mkdir(path: string): Promise<void> {
        await api.sallyFileMkdir({ dirPath: this.scopedPath(path) });
    }

    async rmdir(path: string, recursive?: boolean): Promise<void> {
        // sally-file API doesn't have rmdir; use deleteFile for files
        // This is a simplified approach — for directories, mkdir was used to create them
        // but rmdir isn't critical for the current use case
        await api.sallyFileDelete({ filePath: this.scopedPath(path) });
    }

    async getDownloadUrl(path: string): Promise<string> {
        // For .Sally files, we can read as base64 and create a data URL
        const base64 = await this.readText(path, { encoding: 'base64' });
        return `data:application/octet-stream;base64,${base64}`;
    }
}

export default SallyFileService;