import { IFileService, FileMetadata, FileEntry, ReadOptions, WriteOptions, ListOptions } from './types';
import api from '@api/index';
import { getDesktopPreviewProject, getDesktopFilePreviewUrl, writeDesktopFileViaTransit } from 'chat-list/service/relay-scope';
import { buildWorkspaceFileUrl } from 'chat-list/utils/workspace-file-url';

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

    /**
     * Whether this instance is writing into a desktop project (docs 6.5 / 14.2 A#1).
     *
     * When true, writes must use cloud transit: relaying `/api/file/write` via exec base64-inflates
     * bytes ~1.33× and buffers them whole on both ends; the signaling channel must not carry file bodies.
     * In desk builds, current_project backend is only local/remote, never desktop,
     * so this is always null for the desk app itself — no behavior change.
     */
    private desktopTransitTarget(): { deviceId: string; id: number } | null {
        const desktop = getDesktopPreviewProject();
        return desktop && desktop.id === this.projectId ? desktop : null;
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
        // Agent tools rely on the POST /read contract; keep base64 here.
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
        const url = await this.getContentUrl(path);
        if (!url) throw new Error(`No content URL available for ${path}`);
        // 凭据用默认 same-origin：同源（desk/enter Web）依旧带会话 cookie；
        // 跨源（移动端 Capacitor WebView）鉴权走 URL 上的 ?token=，不能带
        // credentials:'include' —— 那会要求服务端返回
        // Access-Control-Allow-Credentials: true，否则浏览器丢弃 200 响应。
        const resp = await fetch(url, { cache: 'no-store' });
        if (!resp.ok) throw new Error(`Failed to read file (${resp.status})`);
        return resp.blob();
    }

    /**
     * Preview/content URL served by the owning server's GET /workspace/:projectId/*
     * (stream + ETag + Range). Desktop projects use the cloud transit inline URL.
     * The enter/desk variants of buildWorkspaceFileUrl resolve origin and auth.
     */
    async getContentUrl(path: string): Promise<string | null> {
        const cleanPath = path.split('?')[0];
        const desktop = this.desktopTransitTarget();
        if (desktop) {
            const info = await getDesktopFilePreviewUrl(desktop, cleanPath);
            return info.url;
        }
        let sourceId: string | undefined;
        try {
            const saved = localStorage.getItem('current_project');
            const project = saved ? JSON.parse(saved) : null;
            if (project?.id === this.projectId && typeof project.sourceId === 'string') {
                sourceId = project.sourceId;
            }
        } catch { /* invalid saved project — build URL without sourceId */ }
        return buildWorkspaceFileUrl(this.projectId, cleanPath, { sourceId });
    }

    async writeText(path: string, content: string, options?: WriteOptions): Promise<void> {
        const desktop = this.desktopTransitTarget();
        if (desktop) {
            // Match `/api/file/write` semantics: overwrite when target exists
            await writeDesktopFileViaTransit(desktop, path, new Blob([content ?? ''], { type: 'text/plain;charset=utf-8' }));
            return;
        }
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
        // Desktop project: bytes via cloud transit (stash + desk pull), no base64, no exec channel
        const desktop = this.desktopTransitTarget();
        if (desktop) {
            const blob = content instanceof Blob ? content : new Blob([content]);
            await writeDesktopFileViaTransit(desktop, path, blob);
            return;
        }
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