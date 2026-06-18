import { IFileService, FileMetadata, FileEntry, ReadOptions, WriteOptions, ListOptions } from './types';

/**
 * A wrapper service that scopes all file operations to a specific project sub-directory.
 * It automatically prefixes paths when writing/reading, and strips prefixes when listing/stating,
 * providing a transparent virtual workspace for individual projects.
 */
export class ScopedFileService implements IFileService {
  baseService: IFileService;
  projectPrefix: string;

  constructor(
    baseService: IFileService,
    projectPrefix: string
  ) {
    this.baseService = baseService;
    this.projectPrefix = projectPrefix;
    // Normalize prefix: remove trailing slash for clean path joining
    if (this.projectPrefix.endsWith('/')) {
      this.projectPrefix = this.projectPrefix.slice(0, -1);
    }
  }

  /**
   * Translates a scoped path (e.g. "/src/main.ts") to a physical base service path (e.g. "projects/123/src/main.ts")
   */
  resolvePath(path: string): string {
    // Prevent directory traversal attacks or escaping the scope
    let cleanPath = path;
    
    // Normalize path separators and remove escaping segments
    cleanPath = cleanPath.replace(/\\/g, '/');
    while (cleanPath.includes('../')) {
      cleanPath = cleanPath.replace(/\.\.\//g, '');
    }
    
    // Remove leading slash
    if (cleanPath.startsWith('/')) {
      cleanPath = cleanPath.slice(1);
    }

    if (!cleanPath || cleanPath === '.') {
      return this.projectPrefix;
    }

    return this.projectPrefix ? `${this.projectPrefix}/${cleanPath}` : cleanPath;
  }

  /**
   * Strips the project prefix from a path to return a relative scoped path
   */
  restorePath(path: string): string {
    const cleanPath = path.replace(/\\/g, '/');
    const prefix = this.projectPrefix;

    if (cleanPath === prefix) {
      return '/';
    }

    const prefixWithSlash = `${prefix}/`;
    if (cleanPath.startsWith(prefixWithSlash)) {
      return '/' + cleanPath.slice(prefixWithSlash.length);
    }

    return path;
  }

  async exists(path: string): Promise<boolean> {
    return this.baseService.exists(this.resolvePath(path));
  }

  async readText(path: string, options?: ReadOptions): Promise<string> {
    return this.baseService.readText(this.resolvePath(path), options);
  }

  async readBinary(path: string): Promise<Uint8Array> {
    return this.baseService.readBinary(this.resolvePath(path));
  }

  async readBlob(path: string): Promise<Blob> {
    return this.baseService.readBlob(this.resolvePath(path));
  }

  async writeText(path: string, content: string, options?: WriteOptions): Promise<void> {
    await this.baseService.writeText(this.resolvePath(path), content, options);
  }

  async writeBinary(path: string, content: Uint8Array | Blob, options?: WriteOptions): Promise<void> {
    await this.baseService.writeBinary(this.resolvePath(path), content, options);
  }

  async deleteFile(path: string): Promise<void> {
    await this.baseService.deleteFile(this.resolvePath(path));
  }

  async stat(path: string): Promise<FileMetadata> {
    const meta = await this.baseService.stat(this.resolvePath(path));
    return {
      ...meta,
      path: this.restorePath(meta.path)
    };
  }

  async readDir(path: string, options?: ListOptions): Promise<FileEntry[]> {
    const entries = await this.baseService.readDir(this.resolvePath(path), options);
    return entries.map(entry => ({
      ...entry,
      path: this.restorePath(entry.path)
    }));
  }

  async mkdir(path: string): Promise<void> {
    await this.baseService.mkdir(this.resolvePath(path));
  }

  async rmdir(path: string, recursive?: boolean): Promise<void> {
    await this.baseService.rmdir(this.resolvePath(path), recursive);
  }

  async getDownloadUrl(path: string): Promise<string> {
    return this.baseService.getDownloadUrl(this.resolvePath(path));
  }
}
export default ScopedFileService;
