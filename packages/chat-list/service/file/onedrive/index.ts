import { IFileService, FileMetadata, FileEntry, ReadOptions, WriteOptions, ListOptions } from '../types';

export interface OneDriveConfig {
  /**
   * Access token or a dynamic asynchronous function that retrieves a valid Microsoft Graph API access token.
   * Since Microsoft access tokens expire every 1 hour, passing a dynamic function is highly recommended.
   */
  accessToken: string | (() => Promise<string>);
  /**
   * Base directory path in OneDrive where the application files should live (e.g. "/Apps/MateChat").
   * Defaults to the root of the drive.
   */
  rootPath?: string;
  /**
   * The target drive identifier. Defaults to "me/drive" (accesses the logged-in user's OneDrive).
   */
  driveId?: string;
}

/**
 * A Microsoft OneDrive implementation of IFileService.
 * Interacts directly with the Microsoft Graph REST API to read, write, and manage files online.
 */
export class OneDriveFileService implements IFileService {
  private config: OneDriveConfig;
  private driveRootUrl: string;

  constructor(config: OneDriveConfig) {
    this.config = {
      ...config,
      rootPath: config.rootPath ? this.normalizePath(config.rootPath) : ''
    };
    const drive = this.config.driveId || 'me/drive';
    this.driveRootUrl = `https://graph.microsoft.com/v1.0/${drive}`;
  }

  /**
   * Standardize path by fixing slashes
   */
  private normalizePath(path: string): string {
    return path.replace(/\\/g, '/').replace(/\/+$/, '');
  }

  /**
   * Combines config rootPath and the target path cleanly
   */
  private resolvePath(path: string): string {
    let cleanPath = path.replace(/\\/g, '/');
    while (cleanPath.includes('../')) {
      cleanPath = cleanPath.replace(/\.\.\//g, '');
    }
    if (cleanPath.startsWith('/')) {
      cleanPath = cleanPath.slice(1);
    }

    const root = this.config.rootPath || '';
    if (!root) return cleanPath;
    return cleanPath ? `${root}/${cleanPath}` : root;
  }

  /**
   * Helper to parse path into parentPath and name
   */
  private parsePath(path: string): { parentPath: string; name: string } {
    const normalized = this.normalizePath(path);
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
   * Returns a Microsoft Graph URL addressed by path
   * @param path File/Folder relative path
   * @param suffix Append string, e.g. ":/content" or ":/children"
   */
  private getUrl(path: string, suffix = ''): string {
    const cleanPath = this.resolvePath(path);
    if (!cleanPath || cleanPath === '/') {
      return `${this.driveRootUrl}/root${suffix}`;
    }
    const encodedSegments = cleanPath
      .split('/')
      .map(segment => encodeURIComponent(segment))
      .join('/');
    return `${this.driveRootUrl}/root:/${encodedSegments}${suffix}`;
  }

  /**
   * Safe getter for HTTP headers, fetching dynamic OAuth tokens if configured.
   */
  private async getHeaders(contentType = 'application/json'): Promise<HeadersInit> {
    const token = typeof this.config.accessToken === 'function'
      ? await this.config.accessToken()
      : this.config.accessToken;
    
    const headers: Record<string, string> = {
      'Authorization': `Bearer ${token}`
    };
    if (contentType) {
      headers['Content-Type'] = contentType;
    }
    return headers;
  }

  /**
   * Recursively ensures parent directories are created on OneDrive.
   */
  private async ensureParentDirs(path: string): Promise<void> {
    const { parentPath } = this.parsePath(path);
    if (parentPath && parentPath !== '/' && parentPath !== '') {
      const exists = await this.exists(parentPath);
      if (!exists) {
        await this.ensureParentDirs(parentPath);
        await this.mkdir(parentPath);
      }
    }
  }

  async exists(path: string): Promise<boolean> {
    const url = this.getUrl(path);
    try {
      const headers = await this.getHeaders();
      const res = await fetch(url, { method: 'GET', headers });
      if (res.status === 200) return true;
      if (res.status === 404) return false;
      throw new Error(`OneDrive exists API returned status ${res.status}`);
    } catch (e) {
      console.error("OneDrive exists check error:", e);
      return false;
    }
  }

  async readText(path: string, options?: ReadOptions): Promise<string> {
    const url = this.getUrl(path, ':/content');
    const headers = await this.getHeaders('');
    const res = await fetch(url, { method: 'GET', headers });
    
    if (!res.ok) {
      throw new Error(`Failed to readText from OneDrive [${path}]: ${res.statusText} (${res.status})`);
    }

    if (options?.encoding === 'base64') {
      const blob = await res.blob();
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = reader.result as string;
          resolve(result.split(',')[1] || result);
        };
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
    }

    return res.text();
  }

  async readBinary(path: string): Promise<Uint8Array> {
    const url = this.getUrl(path, ':/content');
    const headers = await this.getHeaders('');
    const res = await fetch(url, { method: 'GET', headers });

    if (!res.ok) {
      throw new Error(`Failed to readBinary from OneDrive [${path}]: ${res.statusText} (${res.status})`);
    }

    const buffer = await res.arrayBuffer();
    return new Uint8Array(buffer);
  }

  async readBlob(path: string): Promise<Blob> {
    const url = this.getUrl(path, ':/content');
    const headers = await this.getHeaders('');
    const res = await fetch(url, { method: 'GET', headers });

    if (!res.ok) {
      throw new Error(`Failed to readBlob from OneDrive [${path}]: ${res.statusText} (${res.status})`);
    }

    return res.blob();
  }

  async writeText(path: string, content: string, options?: WriteOptions): Promise<void> {
    await this.ensureParentDirs(path);
    const url = this.getUrl(path, ':/content');

    let body: BodyInit;
    if (options?.encoding === 'base64') {
      const decoded = atob(content);
      const bytes = new Uint8Array(decoded.length);
      for (let i = 0; i < decoded.length; i++) {
        bytes[i] = decoded.charCodeAt(i);
      }
      body = bytes;
    } else {
      body = content;
    }

    const mimeType = options?.mimeType || 'text/plain; charset=utf-8';
    const headers = await this.getHeaders(mimeType);

    const res = await fetch(url, {
      method: 'PUT',
      headers,
      body
    });

    if (!res.ok) {
      throw new Error(`Failed to writeText to OneDrive [${path}]: ${res.statusText} (${res.status})`);
    }
  }

  async writeBinary(path: string, content: Uint8Array | Blob, options?: WriteOptions): Promise<void> {
    await this.ensureParentDirs(path);
    const url = this.getUrl(path, ':/content');

    const mimeType = options?.mimeType || (content instanceof Blob ? content.type : 'application/octet-stream');
    const headers = await this.getHeaders(mimeType);

    const res = await fetch(url, {
      method: 'PUT',
      headers,
      body: content
    });

    if (!res.ok) {
      throw new Error(`Failed to writeBinary to OneDrive [${path}]: ${res.statusText} (${res.status})`);
    }
  }

  async deleteFile(path: string): Promise<void> {
    const url = this.getUrl(path);
    const headers = await this.getHeaders('');
    const res = await fetch(url, { method: 'DELETE', headers });

    if (!res.ok && res.status !== 404) {
      throw new Error(`Failed to deleteFile from OneDrive [${path}]: ${res.statusText} (${res.status})`);
    }
  }

  async stat(path: string): Promise<FileMetadata> {
    const url = this.getUrl(path);
    const headers = await this.getHeaders();
    const res = await fetch(url, { method: 'GET', headers });

    if (!res.ok) {
      throw new Error(`Failed to get stat from OneDrive [${path}]: ${res.statusText} (${res.status})`);
    }

    const item = await res.json();
    return {
      name: item.name,
      path: path,
      size: item.size || 0,
      lastModified: new Date(item.lastModifiedDateTime).getTime(),
      isDirectory: !!item.folder,
      mimeType: item.file?.mimeType
    };
  }

  async readDir(path: string, options?: ListOptions): Promise<FileEntry[]> {
    const url = this.getUrl(path, ':/children');
    const headers = await this.getHeaders();
    const res = await fetch(url, { method: 'GET', headers });

    if (!res.ok) {
      throw new Error(`Failed to readDir from OneDrive [${path}]: ${res.statusText} (${res.status})`);
    }

    const data = await res.json();
    const entries: FileEntry[] = (data.value || []).map((item: any) => {
      const entryPath = path === '/' ? `/${item.name}` : `${path}/${item.name}`;
      return {
        name: item.name,
        path: entryPath,
        isDirectory: !!item.folder,
        size: item.size,
        lastModified: new Date(item.lastModifiedDateTime).getTime()
      };
    });

    if (options?.recursive) {
      const allEntries: FileEntry[] = [];
      for (const entry of entries) {
        allEntries.push(entry);
        if (entry.isDirectory) {
          try {
            const sub = await this.readDir(entry.path, { recursive: true });
            allEntries.push(...sub);
          } catch (e) {
            console.warn("Failed to recursively list OneDrive folder:", entry.path, e);
          }
        }
      }
      return allEntries;
    }

    return entries;
  }

  async mkdir(path: string): Promise<void> {
    const { parentPath, name } = this.parsePath(path);
    const parentUrl = this.getUrl(parentPath, ':/children');
    const headers = await this.getHeaders();

    const res = await fetch(parentUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        name,
        folder: {},
        '@microsoft.graph.conflictBehavior': 'fail'
      })
    });

    if (!res.ok && res.status !== 409) { // 409 means folder already exists
      throw new Error(`Failed to mkdir on OneDrive [${path}]: ${res.statusText} (${res.status})`);
    }
  }

  async rmdir(path: string, recursive?: boolean): Promise<void> {
    // Note: OneDrive's DriveItem delete automatically deletes all children recursively,
    // so we can directly trigger a standard DELETE call regardless of 'recursive' flag.
    await this.deleteFile(path);
  }

  /**
   * Extracts Microsoft Graph's authenticated high-speed temporary download URL,
   * which can be directly fed into browser image tags (<img src={url} />).
   */
  async getDownloadUrl(path: string): Promise<string> {
    const url = this.getUrl(path);
    const headers = await this.getHeaders();
    const res = await fetch(url, { method: 'GET', headers });

    if (!res.ok) {
      throw new Error(`Failed to get download URL from OneDrive [${path}]: ${res.statusText} (${res.status})`);
    }

    const item = await res.json();
    const downloadUrl = item['@microsoft.graph.downloadUrl'];
    if (!downloadUrl) {
      throw new Error(`No download link available for item: ${path}`);
    }

    return downloadUrl;
  }
}
export default OneDriveFileService;
