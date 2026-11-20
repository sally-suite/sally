/**
 * Desktop client-side file sync orchestrator.
 *
 * Coordinates the sync flow:
 * 1. buildManifest() — collect local file hashes via /api/file/manifest
 * 2. fetchPlan() — get diff plan from enterprise /api/file/sync-plan
 * 3. runSync() — push each file via /api/file/sync-push with progress
 *
 * NOTE: buildManifest and runSync use LOCAL scope (desk server).
 *       fetchPlan uses REMOTE scope (enterprise server) via withRemoteScope.
 */
import api from '@api/index';
import { withRemoteScope, withSourceScope } from 'chat-list/service/backend-scope';
import type {
  SyncManifestItem,
  SyncPlanEntry,
  SyncPlanResponse,
  SyncResult,
  SyncConflictPolicy,
  SyncBackupMode,
} from 'chat-list/types/api/file-sync';

export interface SyncOptions {
  localProjectId: number;
  remoteProjectId: number;
  /** Enterprise source owning the target project (multi-enterprise desk). */
  remoteSourceId?: string;
  targetDir?: string;
  conflictPolicy: SyncConflictPolicy;
  backupMode: SyncBackupMode;
  /** Called after each file completes with its result. */
  onProgress?: (completed: number, total: number, result: SyncResult & { path: string }) => void;
  /** AbortSignal to cancel remaining files (already-sent requests complete). */
  signal?: AbortSignal;
}

export interface SyncSummary {
  created: number;
  updated: number;
  identical: number;
  skipped: number;
  stale: number;
  failed: number;
  total: number;
}

/** Generate a run ID for grouping backups: YYYYMMDD-HHmmss. */
export function generateRunId(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const time = `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `${date}-${time}`;
}

/**
 * Collect sha256 manifest for local files and directories.
 */
export async function buildManifest(
  projectId: number,
  paths: string[],
  dirPaths: string[],
): Promise<{ items: SyncManifestItem[]; skipped: any[]; errors: any[] }> {
  const res = await api.fileManifest({ projectId, paths, dirPaths });
  return {
    items: res?.items || [],
    skipped: res?.skipped || [],
    errors: res?.errors || [],
  };
}

/**
 * Fetch the diff plan from the enterprise server.
 * This only transfers hashes, not file bytes.
 * MUST use remote scope — sync-plan only exists on enterprise server.
 */
export async function fetchPlan(
  remoteProjectId: number,
  items: SyncManifestItem[],
  targetDir?: string,
  remoteSourceId?: string,
): Promise<SyncPlanResponse> {
  const run = async () => {
    const res = await api.fileSyncPlan({ projectId: remoteProjectId, targetDir, items });
    return res as SyncPlanResponse;
  };
  // Per-source scope for multi-enterprise targets; legacy default-source
  // cache otherwise.
  return remoteSourceId ? withSourceScope(remoteSourceId, run) : withRemoteScope(run);
}

/**
 * Execute the sync: push each file that needs it (create/conflict) to the enterprise server.
 * Files marked 'identical' or 'invalid' are skipped without transfer.
 */
export async function runSync(
  plan: SyncPlanEntry[],
  options: SyncOptions,
): Promise<SyncSummary> {
  const { localProjectId, remoteProjectId, remoteSourceId, targetDir, conflictPolicy, backupMode, onProgress, signal } = options;
  const runId = generateRunId();

  const summary: SyncSummary = {
    created: 0,
    updated: 0,
    identical: 0,
    skipped: 0,
    stale: 0,
    failed: 0,
    total: plan.length,
  };

  // Filter to entries that need actual transfer
  const toTransfer = plan.filter((e) => e.action === 'create' || e.action === 'conflict');
  const skipped = plan.filter((e) => e.action === 'identical' || e.action === 'invalid');

  // Count skipped entries
  for (const e of skipped) {
    if (e.action === 'identical') summary.identical++;
    else summary.skipped++; // invalid counts as skipped
  }

  let completed = skipped.length;

  // Transfer each file
  for (const entry of toTransfer) {
    if (signal?.aborted) {
      // Cancel remaining
      summary.failed += toTransfer.length - toTransfer.indexOf(entry);
      break;
    }

    try {
      const res = await api.fileSyncPush(
        {
          projectId: localProjectId,
          path: entry.path,
          remoteProjectId,
          sourceId: remoteSourceId,
          targetDir,
          conflictPolicy,
          backupMode,
          runId,
          expectedSha256: entry.existing?.sha256,
        },
        // Pass signal so user-cancel aborts the in-flight fetch
        signal ? { signal } : {},
      );

      const result = res as SyncResult;
      if (result.status === 'created') summary.created++;
      else if (result.status === 'updated') summary.updated++;
      else if (result.status === 'identical') summary.identical++;
      else if (result.status === 'skipped') summary.skipped++;
      else if (result.status === 'stale') summary.stale++;

      onProgress?.(++completed, plan.length, { ...result, path: entry.path });
    } catch (err: any) {
      summary.failed++;
      onProgress?.(++completed, plan.length, {
        status: 'stale',
        sha256: '',
        size: 0,
        path: entry.path,
        error: err?.message || 'sync failed',
      });
    }
  }

  return summary;
}
