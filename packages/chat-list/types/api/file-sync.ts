/**
 * File sync types shared between desk client and servers.
 */

export type SyncConflictPolicy = 'overwrite' | 'backup' | 'skip';
export type SyncBackupMode = 'suffix' | 'dir';
export type SyncStatus = 'created' | 'updated' | 'identical' | 'skipped' | 'stale';
export type SyncAction = 'create' | 'identical' | 'conflict' | 'invalid';

export interface SyncManifestItem {
  path: string; // project-relative
  size: number;
  mtime: number;
  sha256: string;
}

export interface SyncPlanEntry {
  path: string; // original project-relative path
  targetPath: string; // target-project-relative path
  action: SyncAction;
  existing: { size: number; sha256: string; mtime: number } | null;
  reason?: string;
}

export interface SyncResult {
  status: SyncStatus;
  sha256: string;
  size: number;
  backupPath?: string;
  error?: string;
}

export interface SyncPlanRequest {
  projectId: number;
  targetDir?: string;
  items: SyncManifestItem[];
}

export interface SyncPlanResponse {
  entries: SyncPlanEntry[];
  summary: { create: number; identical: number; conflict: number; invalid: number };
}

export interface SyncRequest {
  projectId: number;
  filePath: string;
  targetDir?: string;
  content: string; // base64
  sha256: string;
  size: number;
  mtime?: number;
  conflictPolicy: SyncConflictPolicy;
  backupMode: SyncBackupMode;
  runId?: string;
  expectedSha256?: string;
}

export interface SyncPushRequest {
  projectId: number; // local project
  path: string; // file path in local project
  remoteProjectId: number; // target cloud project
  targetDir?: string;
  conflictPolicy: SyncConflictPolicy;
  backupMode: SyncBackupMode;
  runId?: string;
  expectedSha256?: string;
}
