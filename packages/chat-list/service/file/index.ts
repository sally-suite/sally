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
 * Backend routing helpers.
 *
 * Two orthogonal dimensions on a project:
 * - `backend` (client-only tag, desk): which API host owns the project —
 *   'local' = desk-chat server, 'remote' = enterprise server.
 * - `storage` (medium): what stores the file bytes. On servers it is an
 *   implementation detail (local fs today, s3/onedrive later). On pure
 *   client runtimes (Office/WPS add-ins) 'indexeddb' means there is no
 *   HTTP file backend at all.
 *
 * Routing rule: backend decides the host; storage only matters when there
 * is no HTTP backend (client-only runtime).
 */

/** True when project files live behind an HTTP file API (desk or enterprise server). */
export function hasHttpFileBackend(project: StoredProject | null | undefined): boolean {
    if (project?.backend === 'remote') return true;
    // backend 'local' or absent: fall back to storage medium.
    // 'indexeddb' = pure client runtime (Office/WPS add-ins), no HTTP backend.
    return project?.storage !== 'indexeddb';
}

/** True when the project is owned by the enterprise server (cloud project). */
export function isRemoteBackendProject(project: StoredProject | null | undefined): boolean {
    return project?.backend === 'remote';
}

export function getProjectFileService(): IFileService {
    const saved = localStorage.getItem('current_project');
    let projectId = DEFAULT_PROJECT_ID;
    let project: StoredProject | null = null;

    if (saved) {
        try {
            project = JSON.parse(saved) as StoredProject;
            if (project?.id) {
                projectId = project.id;
            }
        } catch {
            // Ignore invalid saved project and use default id
        }
    }

    // Cloud project (backend === 'remote'): same HTTP file API, but the active
    // backend scope routes requests to the enterprise server, which resolves
    // paths inside the per-user sandbox (e.g. {DATA_DIR}/workspaces/{email}/default).
    if (isRemoteBackendProject(project)) {
        return new LocalFileService(projectId);
    }

    // No HTTP file backend (pure client runtime, storage === 'indexeddb'):
    // use the registered platform service or IndexedDB, scoped per project.
    if (!hasHttpFileBackend(project)) {
        let baseService: IFileService;
        try {
            baseService = FileServiceFactory.get();
        } catch {
            baseService = new IndexedDBFileService();
        }
        return new ScopedFileService(baseService, `projects/${projectId}`);
    }

    // HTTP file backend without the remote tag: desk local projects
    // (backend === 'local') and enterprise web (no backend, storage 'local',
    // same-origin enterprise server). Both use the same API contract.
    return new LocalFileService(projectId);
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
