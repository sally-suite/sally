import { IFileService, FileMetadata, FileEntry, ReadOptions, WriteOptions, ListOptions } from './types';
import api from '@api/index';

/**
 * HTTP file service that talks to the project's owning server via the
 * `/file/*` API contract (desk-chat server for local projects, enterprise
 * server for cloud projects — the active backend scope decides the base URL;
 * on enterprise web it is the same-origin server).
 * Both servers resolve paths server-side from projectId (per-user sandbox on
 * enterprise), so no client-side path scoping is needed.
 */
export class LocalFileService implements IFileService {
    private projectId: number;

    constructor(projectId: number) {
        this.projectId = projectId;
    }

    async exists(path: string): Promise<boolean> {
        const res = await api.fileExists({ projectId: this.projectId, filePath: path });
        return res?.exists ?? false;
    }

    async readText(path: string, options?: ReadOptions): Promise<string> {
        const res = await api.fileRead({
            projectId: this.projectId,
            filePath: path,
            encoding: options?.encoding || 'utf-8'
        });
        return res?.content ?? '';
    }

    async readBinary(path: string): Promise<Uint8Array> {
        const res = await api.fileRead({
            projectId: this.projectId,
            filePath: path,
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
        await api.fileWrite({
            projectId: this.projectId,
            filePath: path,
            content,
            encoding: options?.encoding || 'utf-8'
        });
    }

    /**
     * Converts a Uint8Array to a base64 string by processing in chunks
     * to avoid "Maximum call stack size exceeded" for large files.
     */
    private uint8ArrayToBase64(bytes: Uint8Array): string {
        let binary = '';
        const chunkSize = 8192; // 8KB per chunk to stay safely within call stack limits
        for (let i = 0; i < bytes.length; i += chunkSize) {
            const chunk = bytes.slice(i, i + chunkSize);
            binary += String.fromCharCode.apply(null, Array.from(chunk));
        }
        return btoa(binary);
    }

    async writeBinary(path: string, content: Uint8Array | Blob, options?: WriteOptions): Promise<void> {
        let base64: string;
        if (content instanceof Blob) {
            const buffer = await content.arrayBuffer();
            const bytes = new Uint8Array(buffer);
            base64 = this.uint8ArrayToBase64(bytes);
        } else {
            base64 = this.uint8ArrayToBase64(content);
        }
        await api.fileWrite({
            projectId: this.projectId,
            filePath: path,
            content: base64,
            encoding: 'base64'
        });
    }

    async deleteFile(path: string): Promise<void> {
        await api.fileDelete({
            projectId: this.projectId,
            filePath: path
        });
    }

    async stat(path: string): Promise<FileMetadata> {
        const res = await api.fileStat({
            projectId: this.projectId,
            filePath: path
        });
        return res as FileMetadata;
    }

    async readDir(path: string, options?: ListOptions): Promise<FileEntry[]> {
        const res = await api.fileList({
            projectId: this.projectId,
            dirPath: path,
            recursive: options?.recursive ?? false
        });
        return res?.entries ?? [];
    }

    async mkdir(path: string): Promise<void> {
        await api.fileMkdir({
            projectId: this.projectId,
            dirPath: path
        });
    }

    async rmdir(path: string, recursive?: boolean): Promise<void> {
        await api.fileRmdir({
            projectId: this.projectId,
            dirPath: path,
            recursive: recursive ?? false
        });
    }

    async getDownloadUrl(path: string): Promise<string> {
        const res = await api.fileDownloadUrl({
            projectId: this.projectId,
            filePath: path
        });
        // Fallback: return a data URL by reading the file content
        if (!res?.url) {
            const base64 = await this.readText(path, { encoding: 'base64' });
            return `data:application/octet-stream;base64,${base64}`;
        }
        return res?.url as string;
    }
}

export default LocalFileService;