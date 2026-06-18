import { IFileService } from './types';

export * from './types';
export * from './scoped';
export * from './indexeddb';
export * from './wps';
export * from './onedrive';
export * from './local';

import { IndexedDBFileService } from './indexeddb';
import { LocalFileService } from './local';
import { ScopedFileService } from './scoped';

const DEFAULT_PROJECT_ID = 0;

interface StoredProject {
    id?: number;
    storage?: string;
    [key: string]: any;
}

/**
 * Get a project-scoped file service for the currently active project.
 * Reads the active project from localStorage ('current_project').
 * Falls back to a default project scope when no project is selected.
 *
 * For desktop versions with storage === 'local', uses LocalFileService
 * which communicates with the desk-chat backend via HTTP APIs.
 * Otherwise falls back to the registered FileServiceFactory or IndexedDB.
 */
export function getProjectFileService(): IFileService {
    const saved = localStorage.getItem('current_project');
    let projectId = DEFAULT_PROJECT_ID;
    let storageType = '';

    if (saved) {
        try {
            const project = JSON.parse(saved) as StoredProject;
            if (project?.id) {
                projectId = project.id;
            }
            if (project?.storage) {
                storageType = project.storage;
            }
        } catch {
            // Ignore invalid saved project and use default id
        }
    }

    let baseService: IFileService;

    // If the project uses local filesystem storage, use LocalFileService via HTTP APIs
    // Note: LocalFileService is NOT wrapped with ScopedFileService because the backend
    // already resolves paths based on the projectId from the database (absolute path).
    // The ScopedFileService's path prefix (e.g. 'projects/3') only applies to IndexedDB.
    if (storageType === 'local') {
        return new LocalFileService(projectId);
    }

    try {
        baseService = FileServiceFactory.get();
    } catch {
        baseService = new IndexedDBFileService();
    }

    return new ScopedFileService(baseService, `projects/${projectId}`);
}

/**
 * Global factory and registry for the active File Service.
 * Allows bootstrapping the application with different implementations (OSS, local fs, IndexedDB)
 * depending on the target runtime platform.
 */
export class FileServiceFactory {
  private static instance: IFileService;

  /**
   * Register the platform-specific File Service implementation during application boot.
   */
  static register(service: IFileService) {
    this.instance = service;
  }

  /**
   * Get the registered File Service instance.
   */
  static get(): IFileService {
    if (!this.instance) {
      throw new Error(
        "FileService has not been initialized. Please call FileServiceFactory.register() during application bootstrapping."
      );
    }
    return this.instance;
  }
}

/**
 * Convenient shorthand function to retrieve the active File Service instance.
 * Usage:
 *   import { fs } from '@/service/file';
 *   await fs().writeText('/notes.txt', 'hello');
 */
export const fs = () => FileServiceFactory.get();
