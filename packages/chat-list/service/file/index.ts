import { IFileService } from './types';

export * from './types';
export * from './scoped';
export * from './indexeddb';
export * from './wps';
export * from './onedrive';

import { IndexedDBFileService } from './indexeddb';
import { ScopedFileService } from './scoped';

const DEFAULT_PROJECT_ID = 0;

/**
 * Get a project-scoped file service for the currently active project.
 * Reads the active project from localStorage ('current_project').
 * Falls back to a default project scope when no project is selected.
 */
export function getProjectFileService(): IFileService {
    const saved = localStorage.getItem('current_project');
    let projectId = DEFAULT_PROJECT_ID;

    if (saved) {
        try {
            const project = JSON.parse(saved) as { id?: number };
            if (project?.id) {
                projectId = project.id;
            }
        } catch {
            // Ignore invalid saved project and use default id
        }
    }

    let baseService: IFileService;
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
