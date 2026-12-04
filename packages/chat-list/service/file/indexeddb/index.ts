import { openDB, IDBPDatabase } from 'idb';
import { IFileService, FileMetadata, FileEntry, ReadOptions, WriteOptions, ListOptions } from '../types';

interface DBFileRecord {
  path: string;         // Primary key, e.g. "/src/main.ts" or "/projects/123/readme.md"
  name: string;         // E.g. "main.ts" or "readme.md"
  parentPath: string;   // E.g. "/src" or "/projects/123". Crucial for quick readDir prefix querying!
  isDirectory: boolean;
  data?: Blob;          // Stored binary content (Blobs are supported natively in IndexedDB!)
  text?: string;        // Stored text content
  size: number;
  lastModified: number;
  mimeType?: string;
}

/**
 * An IndexedDB implementation of IFileService for in-browser persistent file storage.
 * Leverages the Promise-based 'idb' library to manage file CRUD and virtual directories.
 */
export class IndexedDBFileService implements IFileService {
  private dbPromise: Promise<IDBPDatabase>;
  private storeName = 'files';

  constructor(dbName = 'mate-chat-vfs') {
    this.dbPromise = openDB(dbName, 1, {
      upgrade: (db) => {
        if (!db.objectStoreNames.contains(this.storeName)) {
          const store = db.createObjectStore(this.storeName, { keyPath: 'path' });
          // Create parentPath index for efficient non-recursive readDir
          store.createIndex('parentPath', 'parentPath', { unique: false });
        }
      }
    });
  }

  /**
   * Helper to parse path into parentPath and file/folder name
   */
  private parsePath(path: string): { parentPath: string; name: string } {
    const normalized = path.replace(/\\/g, '/').replace(/\/+$/, '');
    if (!normalized || normalized === '/') {
      return { parentPath: '', name: '/' };
    }
    const lastIndex = normalized.lastIndexOf('/');
    if (lastIndex === -1) {
      return { parentPath: '/', name: normalized };
    }
    const parent = normalized.slice(0, lastIndex) || '/';
    const name = normalized.slice(lastIndex + 1);
    return { parentPath: parent, name };
  }

  /**
   * Recursively ensures that parent directories exist in the DB.
   */
  private async ensureParentDirs(path: string, tx: any): Promise<void> {
    const { parentPath } = this.parsePath(path);
    if (parentPath && parentPath !== '/' && parentPath !== '') {
      // Recursively make sure upper levels exist
      await this.ensureParentDirs(parentPath, tx);
      
      const existing = await tx.store.get(parentPath);
      if (!existing) {
        const { parentPath: gp, name } = this.parsePath(parentPath);
        await tx.store.put({
          path: parentPath,
          name,
          parentPath: gp,
          isDirectory: true,
          size: 0,
          lastModified: Date.now()
        });
      } else if (!existing.isDirectory) {
        throw new Error(`Conflict: Parent path '${parentPath}' exists but is a file.`);
      }
    }
  }

  async exists(path: string): Promise<boolean> {
    const db = await this.dbPromise;
    const record = await db.get(this.storeName, path);
    return !!record;
  }

  async readText(path: string, options?: ReadOptions): Promise<string> {
    const db = await this.dbPromise;
    const record = await db.get(this.storeName, path);
    if (!record) {
      throw new Error(`File not found: ${path}`);
    }
    if (record.isDirectory) {
      throw new Error(`Cannot readText from directory: ${path}`);
    }

    if (record.text !== undefined) {
      return record.text;
    }
    if (record.data) {
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        if (options?.encoding === 'base64') {
          reader.readAsDataURL(record.data!);
        } else {
          reader.readAsText(record.data!);
        }
      }).then(res => {
        if (options?.encoding === 'base64' && res.includes(',')) {
          return res.split(',')[1];
        }
        return res;
      });
    }
    return '';
  }

  async readBinary(path: string): Promise<Uint8Array> {
    const db = await this.dbPromise;
    const record = await db.get(this.storeName, path);
    if (!record) {
      throw new Error(`File not found: ${path}`);
    }
    if (record.isDirectory) {
      throw new Error(`Cannot readBinary from directory: ${path}`);
    }

    if (record.data) {
      const buffer = await record.data.arrayBuffer();
      return new Uint8Array(buffer);
    }
    if (record.text !== undefined) {
      return new TextEncoder().encode(record.text);
    }
    return new Uint8Array(0);
  }

  async readBlob(path: string): Promise<Blob> {
    const db = await this.dbPromise;
    const record = await db.get(this.storeName, path);
    if (!record) {
      throw new Error(`File not found: ${path}`);
    }
    if (record.isDirectory) {
      throw new Error(`Cannot readBlob from directory: ${path}`);
    }

    if (record.data) {
      return record.data;
    }
    if (record.text !== undefined) {
      return new Blob([record.text], { type: record.mimeType || 'text/plain' });
    }
    return new Blob([], { type: record.mimeType || 'application/octet-stream' });
  }

  async writeText(path: string, content: string, options?: WriteOptions): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction(this.storeName, 'readwrite');
    
    await this.ensureParentDirs(path, tx);
    const { parentPath, name } = this.parsePath(path);
    const mimeType = options?.mimeType || 'text/plain';

    await tx.store.put({
      path,
      name,
      parentPath,
      isDirectory: false,
      text: content,
      size: new TextEncoder().encode(content).length,
      lastModified: Date.now(),
      mimeType
    });
    await tx.done;
  }

  async writeBinary(path: string, content: Uint8Array | Blob, options?: WriteOptions): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction(this.storeName, 'readwrite');
    
    await this.ensureParentDirs(path, tx);
    const { parentPath, name } = this.parsePath(path);
    const mimeType = options?.mimeType || (content instanceof Blob ? content.type : 'application/octet-stream');

    const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });

    await tx.store.put({
      path,
      name,
      parentPath,
      isDirectory: false,
      data: blob,
      size: blob.size,
      lastModified: Date.now(),
      mimeType
    });
    await tx.done;
  }

  async deleteFile(path: string): Promise<void> {
    const db = await this.dbPromise;
    const record = await db.get(this.storeName, path);
    if (!record) return;
    if (record.isDirectory) {
      throw new Error(`Cannot delete directory with deleteFile: ${path}`);
    }
    await db.delete(this.storeName, path);
  }

  async stat(path: string): Promise<FileMetadata> {
    const db = await this.dbPromise;
    const record = await db.get(this.storeName, path);
    if (!record) {
      // Virtual root directory
      if (path === '/' || path === '') {
        return {
          name: '/',
          path: '/',
          size: 0,
          lastModified: 0,
          isDirectory: true
        };
      }
      throw new Error(`File or directory not found: ${path}`);
    }
    return {
      name: record.name,
      path: record.path,
      size: record.size,
      lastModified: record.lastModified,
      isDirectory: record.isDirectory,
      mimeType: record.mimeType
    };
  }

  async readDir(path: string, options?: ListOptions): Promise<FileEntry[]> {
    const db = await this.dbPromise;
    const normalizedPath = path.replace(/\/+$/, '') || '/';

    if (options?.recursive) {
      const all = await db.getAll(this.storeName);
      const prefix = normalizedPath === '/' ? '/' : `${normalizedPath}/`;
      return all
        .filter(item => {
          if (normalizedPath === '/') {
            return item.path !== '/';
          }
          return item.path.startsWith(prefix);
        })
        .map(item => ({
          name: item.name,
          path: item.path,
          isDirectory: item.isDirectory,
          size: item.size,
          lastModified: item.lastModified
        }));
    } else {
      const index = db.transaction(this.storeName).store.index('parentPath');
      const items = await index.getAll(normalizedPath);
      return items.map(item => ({
        name: item.name,
        path: item.path,
        isDirectory: item.isDirectory,
        size: item.size,
        lastModified: item.lastModified
      }));
    }
  }

  async mkdir(path: string): Promise<void> {
    const db = await this.dbPromise;
    const tx = db.transaction(this.storeName, 'readwrite');
    
    const normalized = path.replace(/\/+$/, '') || '/';
    await this.ensureParentDirs(normalized, tx);

    const existing = await tx.store.get(normalized);
    if (existing) {
      if (existing.isDirectory) {
        await tx.done;
        return;
      }
      throw new Error(`Path already exists as a file: ${normalized}`);
    }

    const { parentPath, name } = this.parsePath(normalized);
    await tx.store.put({
      path: normalized,
      name,
      parentPath,
      isDirectory: true,
      size: 0,
      lastModified: Date.now()
    });
    await tx.done;
  }

  async rmdir(path: string, recursive?: boolean): Promise<void> {
    const db = await this.dbPromise;
    const normalized = path.replace(/\/+$/, '') || '/';
    const tx = db.transaction(this.storeName, 'readwrite');

    const record = await tx.store.get(normalized);
    if (!record) {
      throw new Error(`Directory not found: ${normalized}`);
    }
    if (!record.isDirectory) {
      throw new Error(`Path is not a directory: ${normalized}`);
    }

    const index = tx.store.index('parentPath');
    const directChildren = await index.getAll(normalized);

    if (directChildren.length > 0 && !recursive) {
      throw new Error(`Directory is not empty: ${normalized}`);
    }

    if (recursive) {
      // Find all nested records that match prefix
      const all = await tx.store.getAll();
      const prefix = `${normalized}/`;
      for (const item of all) {
        if (item.path.startsWith(prefix)) {
          await tx.store.delete(item.path);
        }
      }
    }

    await tx.store.delete(normalized);
    await tx.done;
  }

  async getDownloadUrl(path: string): Promise<string> {
    const record = await (await this.dbPromise).get(this.storeName, path);
    if (!record) {
      throw new Error(`File not found: ${path}`);
    }
    if (record.isDirectory) {
      throw new Error(`Cannot get download URL of a directory: ${path}`);
    }

    let blob = record.data;
    if (!blob) {
      blob = new Blob([record.text || ''], { type: record.mimeType || 'text/plain' });
    }
    return URL.createObjectURL(blob);
  }
}
export default IndexedDBFileService;
