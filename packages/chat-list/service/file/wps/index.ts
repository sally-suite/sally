
import { IFileService, FileMetadata, FileEntry, ReadOptions, WriteOptions, ListOptions } from '../types';
declare const wps: any;

/**
 * Safe helper to fetch the global WPS object.
 * Prevents reference errors in non-WPS environments (like standard browser development/SSR).
 */
const getWps = (): any => {
  if (typeof window !== 'undefined' && (window as any).wps) {
    return (window as any).wps;
  }
  if (typeof wps !== 'undefined') {
    return wps;
  }
  return null;
};

/**
 * A WPS JS FileSystem implementation of IFileService.
 * Operates on the local hard disk within the WPS JS Add-in runtime sandbox.
 */
export class WpsFileSystemService implements IFileService {
  private rootPath: string;

  constructor(rootPath?: string) {
    const wpsObj = getWps();
    if (rootPath) {
      this.rootPath = this.normalizePath(rootPath);
    } else {
      try {
        if (wpsObj && wpsObj.FileSystem && typeof wpsObj.FileSystem.tmpdir === 'function') {
          const temp = wpsObj.FileSystem.tmpdir();
          this.rootPath = this.normalizePath(temp + '/mate-chat');
        } else {
          this.rootPath = '/tmp/mate-chat';
        }
      } catch (e) {
        this.rootPath = '/tmp/mate-chat';
      }
    }

    // Attempt to initialize the workspace directory
    try {
      this.ensureDirExists(this.rootPath);
    } catch (e) {
      console.warn("Failed to initialize WPS FileSystem workspace root directory:", e);
    }
  }

  /**
   * Helper to replace backslashes and strip trailing slashes
   */
  private normalizePath(path: string): string {
    return path.replace(/\\/g, '/').replace(/\/+$/, '');
  }

  /**
   * Resolve a relative scoped path to a physical disk absolute path
   */
  private resolvePath(path: string): string {
    let cleanPath = path.replace(/\\/g, '/');
    while (cleanPath.includes('../')) {
      cleanPath = cleanPath.replace(/\.\.\//g, '');
    }
    if (cleanPath.startsWith('/')) {
      cleanPath = cleanPath.slice(1);
    }
    return `${this.rootPath}/${cleanPath}`;
  }

  /**
   * Safe recursive folder creation
   */
  private ensureDirExists(dirPath: string): void {
    const wpsObj = getWps();
    if (!wpsObj || !wpsObj.FileSystem) return;

    const normalized = this.normalizePath(dirPath);
    if (wpsObj.FileSystem.Exists(normalized)) {
      return;
    }

    const lastSlash = normalized.lastIndexOf('/');
    if (lastSlash !== -1) {
      const parent = normalized.slice(0, lastSlash);
      if (parent && parent !== normalized) {
        this.ensureDirExists(parent);
      }
    }

    try {
      wpsObj.FileSystem.mkdirSync(normalized);
    } catch (e) {
      // Ignored if folder was created concurrently or already exists
    }
  }

  async exists(path: string): Promise<boolean> {
    const wpsObj = getWps();
    if (!wpsObj || !wpsObj.FileSystem) return false;
    const fullPath = this.resolvePath(path);
    return Promise.resolve(!!wpsObj.FileSystem.Exists(fullPath));
  }

  async readText(path: string, options?: ReadOptions): Promise<string> {
    const wpsObj = getWps();
    if (!wpsObj || !wpsObj.FileSystem) {
      throw new Error("WPS FileSystem API is not available in the current environment.");
    }
    const fullPath = this.resolvePath(path);
    const binaryStr = await wpsObj.FileSystem.readAsBinaryString(fullPath);

    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }

    if (options?.encoding === 'base64') {
      let binary = '';
      for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      return btoa(binary);
    }

    return new TextDecoder('utf-8').decode(bytes);
  }

  async readBinary(path: string): Promise<Uint8Array> {
    const wpsObj = getWps();
    if (!wpsObj || !wpsObj.FileSystem) {
      throw new Error("WPS FileSystem API is not available in the current environment.");
    }
    const fullPath = this.resolvePath(path);
    const binaryStr = await wpsObj.FileSystem.readAsBinaryString(fullPath);

    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return bytes;
  }

  async readBlob(path: string): Promise<Blob> {
    const bytes = await this.readBinary(path);
    const ext = path.split('.').pop()?.toLowerCase();
    const mimeMap: Record<string, string> = {
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      gif: 'image/gif',
      svg: 'image/svg+xml',
      txt: 'text/plain',
      json: 'application/json',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    };
    const mimeType = ext ? mimeMap[ext] : 'application/octet-stream';
    return new Blob([bytes], { type: mimeType });
  }

  async writeText(path: string, content: string, options?: WriteOptions): Promise<void> {
    const wpsObj = getWps();
    if (!wpsObj || !wpsObj.FileSystem) {
      throw new Error("WPS FileSystem API is not available in the current environment.");
    }
    const fullPath = this.resolvePath(path);

    // Ensure parent folders are built
    const lastSlash = fullPath.lastIndexOf('/');
    if (lastSlash !== -1) {
      this.ensureDirExists(fullPath.slice(0, lastSlash));
    }

    let bytes: Uint8Array;
    if (options?.encoding === 'base64') {
      const decoded = atob(content);
      bytes = new Uint8Array(decoded.length);
      for (let i = 0; i < decoded.length; i++) {
        bytes[i] = decoded.charCodeAt(i);
      }
    } else {
      bytes = new TextEncoder().encode(content);
    }

    let binaryStr = '';
    for (let i = 0; i < bytes.length; i++) {
      binaryStr += String.fromCharCode(bytes[i]);
    }
    await wpsObj.FileSystem.writeAsBinaryString(fullPath, binaryStr);
  }

  async writeBinary(path: string, content: Uint8Array | Blob, options?: WriteOptions): Promise<void> {
    const wpsObj = getWps();
    if (!wpsObj || !wpsObj.FileSystem) {
      throw new Error("WPS FileSystem API is not available in the current environment.");
    }
    const fullPath = this.resolvePath(path);

    // Ensure parent folders are built
    const lastSlash = fullPath.lastIndexOf('/');
    if (lastSlash !== -1) {
      this.ensureDirExists(fullPath.slice(0, lastSlash));
    }

    let bytes: Uint8Array;
    if (content instanceof Blob) {
      bytes = new Uint8Array(await content.arrayBuffer());
    } else {
      bytes = content;
    }

    let binaryStr = '';
    for (let i = 0; i < bytes.length; i++) {
      binaryStr += String.fromCharCode(bytes[i]);
    }
    await wpsObj.FileSystem.writeAsBinaryString(fullPath, binaryStr);
  }

  async deleteFile(path: string): Promise<void> {
    const wpsObj = getWps();
    if (!wpsObj || !wpsObj.FileSystem) return;
    const fullPath = this.resolvePath(path);
    if (wpsObj.FileSystem.Exists(fullPath)) {
      await wpsObj.FileSystem.Remove(fullPath);
    }
  }

  async stat(path: string): Promise<FileMetadata> {
    const wpsObj = getWps();
    if (!wpsObj || !wpsObj.FileSystem) {
      throw new Error("WPS FileSystem API is not available in the current environment.");
    }
    const fullPath = this.resolvePath(path);
    if (!wpsObj.FileSystem.Exists(fullPath)) {
      throw new Error(`File or directory does not exist: ${path}`);
    }

    let isDirectory = false;
    let size = 0;
    let lastModified = Date.now();

    try {
      if (typeof wpsObj.FileSystem.statSync === 'function') {
        const stats = wpsObj.FileSystem.statSync(fullPath);
        if (stats) {
          isDirectory = typeof stats.isDirectory === 'function' ? stats.isDirectory() : !!stats.isDirectory;
          size = stats.size || 0;
          lastModified = stats.mtime ? new Date(stats.mtime).getTime() : Date.now();
        }
      }
    } catch (e) {
      // Safe fallback: directories in wps are usually checked via readdir Sync or custom helpers
    }

    const name = path.split('/').pop() || '/';
    return {
      name,
      path,
      size,
      lastModified,
      isDirectory
    };
  }

  async readDir(path: string, options?: ListOptions): Promise<FileEntry[]> {
    const wpsObj = getWps();
    if (!wpsObj || !wpsObj.FileSystem) {
      throw new Error("WPS FileSystem API is not available in the current environment.");
    }
    const fullPath = this.resolvePath(path);
    if (!wpsObj.FileSystem.Exists(fullPath)) {
      throw new Error(`Directory does not exist: ${path}`);
    }

    let files: string[] = [];
    try {
      if (typeof wpsObj.FileSystem.readdirSync === 'function') {
        files = wpsObj.FileSystem.readdirSync(fullPath);
      }
    } catch (e) {
      throw new Error(`Failed to list directory '${path}': ${e}`);
    }

    const entries: FileEntry[] = [];
    for (const name of files) {
      const relativePath = path === '/' ? `/${name}` : `${path}/${name}`;
      let isDirectory = false;
      let size = 0;
      let lastModified = Date.now();

      try {
        if (typeof wpsObj.FileSystem.statSync === 'function') {
          const stats = wpsObj.FileSystem.statSync(this.resolvePath(relativePath));
          if (stats) {
            isDirectory = typeof stats.isDirectory === 'function' ? stats.isDirectory() : !!stats.isDirectory;
            size = stats.size || 0;
            lastModified = stats.mtime ? new Date(stats.mtime).getTime() : Date.now();
          }
        }
      } catch (e) { }

      entries.push({
        name,
        path: relativePath,
        isDirectory,
        size,
        lastModified
      });
    }

    if (options?.recursive) {
      const allEntries: FileEntry[] = [];
      for (const entry of entries) {
        allEntries.push(entry);
        if (entry.isDirectory) {
          try {
            const subEntries = await this.readDir(entry.path, { recursive: true });
            allEntries.push(...subEntries);
          } catch (e) { }
        }
      }
      return allEntries;
    }

    return entries;
  }

  async mkdir(path: string): Promise<void> {
    const fullPath = this.resolvePath(path);
    this.ensureDirExists(fullPath);
    return Promise.resolve();
  }

  async rmdir(path: string, recursive?: boolean): Promise<void> {
    const wpsObj = getWps();
    if (!wpsObj || !wpsObj.FileSystem) return;

    const fullPath = this.resolvePath(path);
    if (!wpsObj.FileSystem.Exists(fullPath)) return;

    if (recursive && typeof wpsObj.FileSystem.readdirSync === 'function') {
      let files: string[] = [];
      try {
        files = wpsObj.FileSystem.readdirSync(fullPath);
      } catch (e) { }

      for (const name of files) {
        const subPath = path === '/' ? `/${name}` : `${path}/${name}`;
        const subFullPath = this.resolvePath(subPath);

        let isDir = false;
        try {
          if (typeof wpsObj.FileSystem.statSync === 'function') {
            const stats = wpsObj.FileSystem.statSync(subFullPath);
            isDir = typeof stats.isDirectory === 'function' ? stats.isDirectory() : !!stats.isDirectory;
          }
        } catch (e) { }

        if (isDir) {
          await this.rmdir(subPath, true);
        } else {
          await wpsObj.FileSystem.Remove(subFullPath);
        }
      }
    }

    await wpsObj.FileSystem.Remove(fullPath);
  }

  /**
   * For local WPS JS runtimes, the URL is the absolute physical disk path.
   * WPS JS APIs (like InlineShapes.AddPicture) can directly consume physical absolute file paths.
   */
  async getDownloadUrl(path: string): Promise<string> {
    return Promise.resolve(this.resolvePath(path));
  }
}
export default WpsFileSystemService;
