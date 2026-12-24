export interface FileMetadata {
  name: string;
  path: string;
  size: number;
  lastModified: number;
  isDirectory: boolean;
  mimeType?: string;
}

export interface FileEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  size?: number;
  lastModified?: number;
}

export interface ReadOptions {
  encoding?: 'utf-8' | 'base64';
}

export interface WriteOptions {
  encoding?: 'utf-8' | 'base64';
  mimeType?: string;
}

export interface ListOptions {
  recursive?: boolean;
}

export interface IFileService {
  /**
   * Check if a file or directory exists.
   * @param path The absolute or relative path to the file/directory.
   */
  exists(path: string): Promise<boolean>;

  /**
   * Read file content as a UTF-8 or Base64 string.
   * @param path File path.
   * @param options Encoding configuration.
   */
  readText(path: string, options?: ReadOptions): Promise<string>;

  /**
   * Read file content as a binary array.
   * @param path File path.
   */
  readBinary(path: string): Promise<Uint8Array>;

  /**
   * Read file content as a Blob. Extremely useful in browsers for images and media.
   * @param path File path.
   */
  readBlob(path: string): Promise<Blob>;

  /**
   * Directly loadable content URL (http(s) or blob:) for preview consumers
   * (<img>, iframe, viewer url mode). Optional: services without a URL-backed
   * store omit it and callers fall back to readBlob.
   * @param path File path.
   */
  getContentUrl?(path: string): Promise<string | null>;

  /**
   * Write string/text content to a file. Creates parent directories if needed.
   * @param path File path.
   * @param content String data.
   * @param options Write options including encoding and MIME type.
   */
  writeText(path: string, content: string, options?: WriteOptions): Promise<void>;

  /**
   * Write binary data or Blob to a file. Creates parent directories if needed.
   * @param path File path.
   * @param content Binary array or browser Blob/File.
   * @param options Write options.
   */
  writeBinary(path: string, content: Uint8Array | Blob, options?: WriteOptions): Promise<void>;

  /**
   * Delete a single file.
   * @param path File path.
   */
  deleteFile(path: string): Promise<void>;

  /**
   * Get metadata/stats of a file or directory.
   * @param path Path to the file or directory.
   */
  stat(path: string): Promise<FileMetadata>;

  /**
   * List files and sub-directories within a directory path.
   * @param path Directory path.
   * @param options List options like recursive search.
   */
  readDir(path: string, options?: ListOptions): Promise<FileEntry[]>;

  /**
   * Create a directory. Should support recursive creation (mkdir -p).
   * @param path Directory path.
   */
  mkdir(path: string): Promise<void>;

  /**
   * Delete a directory.
   * @param path Directory path.
   * @param recursive If true, deletes all contents inside the directory.
   */
  rmdir(path: string, recursive?: boolean): Promise<void>;

  /**
   * Get a public or temporary download/access URL for the file.
   * - Cloud Object Storage: Returns a pre-signed URL or CDN link.
   * - Local Folder: Returns a custom web-server URL or file URI.
   * - IndexedDB: Returns a local Blob/Object URL (URL.createObjectURL).
   * @param path File path.
   */
  getDownloadUrl(path: string): Promise<string>;
}
