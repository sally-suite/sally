/**
 * Pluggable file upload service.
 * Current implementation: in-memory store.
 * Switch to OSS / filesystem by replacing the exported `uploadService` instance.
 */

export interface UploadedFile {
  /** Unique ID assigned at upload time */
  fileId: string;
  /** Original file name */
  fileName: string;
  /** MIME type */
  fileType: string;
  /** File size in bytes */
  size: number;
  /** Virtual URL — mem://fileId for the in-memory impl */
  url: string;
}

export interface IUploadService {
  /** Upload a File, returns metadata */
  upload(file: File): Promise<UploadedFile>;
  /** Get the raw binary buffer for a file */
  getBuffer(fileId: string): Promise<Uint8Array | null>;
  /** Get metadata only */
  getMeta(fileId: string): UploadedFile | null;
  /** List all uploaded files */
  list(): UploadedFile[];
  /** Remove a specific file */
  remove(fileId: string): void;
  /** Clear all stored files (e.g. on new chat) */
  clear(): void;
}

// ─── In-memory implementation ─────────────────────────────────────────────────

class MemoryUploadService implements IUploadService {
  private store = new Map<string, { meta: UploadedFile; buffer: Uint8Array }>();

  async upload(file: File): Promise<UploadedFile> {
    const fileId = crypto.randomUUID();
    const buffer = new Uint8Array(await file.arrayBuffer());
    const meta: UploadedFile = {
      fileId,
      fileName: file.name,
      fileType: file.type || '',
      size: file.size,
      url: `mem://${fileId}`,
    };
    this.store.set(fileId, { meta, buffer });
    return meta;
  }

  async getBuffer(fileId: string): Promise<Uint8Array | null> {
    return this.store.get(fileId)?.buffer ?? null;
  }

  getMeta(fileId: string): UploadedFile | null {
    return this.store.get(fileId)?.meta ?? null;
  }

  list(): UploadedFile[] {
    return Array.from(this.store.values()).map((v) => v.meta);
  }

  remove(fileId: string): void {
    this.store.delete(fileId);
  }

  clear(): void {
    this.store.clear();
  }
}

/** Singleton — import this everywhere you need file access */
export const uploadService: IUploadService = new MemoryUploadService();
