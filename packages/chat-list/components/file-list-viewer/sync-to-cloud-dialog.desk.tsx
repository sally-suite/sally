/**
 * Sync to Cloud dialog — select target cloud project, conflict policy,
 * preview diff plan, and execute sync with progress.
 */
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, XCircle, AlertCircle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from 'chat-list/components/ui/dialog';
import { Button } from 'chat-list/components/ui/button';
import { Input } from 'chat-list/components/ui/input';
import { Label } from 'chat-list/components/ui/label';
import { RadioGroup, RadioGroupItem } from 'chat-list/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from 'chat-list/components/ui/select';
import { ScrollArea } from 'chat-list/components/ui/scroll-area';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import { isRemoteAuthenticated, getRemoteSources, formatSourceUrl } from 'chat-list/local/remote';
import type { IProject } from 'chat-list/types/api/user';
import type {
  SyncConflictPolicy,
  SyncBackupMode,
  SyncPlanEntry,
  SyncResult,
} from 'chat-list/types/api/file-sync';
import {
  buildManifest,
  fetchPlan,
  runSync,
  generateRunId,
  type SyncSummary,
} from 'chat-list/service/file-sync.desk';

interface SyncToCloudDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Selected file paths (project-relative). */
  selectedFiles: string[];
  /** Selected folder paths (project-relative). */
  selectedFolders: string[];
}

type Step = 'config' | 'syncing' | 'done';

export default function SyncToCloudDialog({
  open,
  onOpenChange,
  selectedFiles,
  selectedFolders,
}: SyncToCloudDialogProps) {
  const { t } = useTranslation(['base']);
  const currentProject = useProjectStore((s) => s.currentProject);
  const projects = useProjectStore((s) => s.projects);

  // Remote projects available as sync targets, grouped per enterprise source
  // (project ids may repeat across sources — the select value is a composite key).
  const remoteProjects = useMemo(
    () => (projects || []).filter((p: IProject) => p.backend === 'remote') as IProject[],
    [projects],
  );
  const projectKey = (p: IProject) => `${p.sourceId || ''}:${p.id}`;
  const remoteGroups = useMemo(() => {
    const urlById = new Map(getRemoteSources().map((s) => [s.id, s.baseUrl]));
    const groups: { sourceId: string; sourceLabel: string; sourceUrl: string; projects: IProject[] }[] = [];
    for (const p of remoteProjects) {
      const key = p.sourceId || '';
      let group = groups.find((g) => g.sourceId === key);
      if (!group) {
        group = {
          sourceId: key,
          sourceLabel: p.sourceLabel || '',
          sourceUrl: urlById.get(key) || '',
          projects: [],
        };
        groups.push(group);
      }
      group.projects.push(p);
    }
    return groups;
  }, [remoteProjects]);

  // Form state
  const [targetKey, setTargetKey] = useState('');
  const targetProject = useMemo(
    () => remoteProjects.find((p) => projectKey(p) === targetKey) || null,
    [remoteProjects, targetKey],
  );
  const [targetDir, setTargetDir] = useState('');
  const [conflictPolicy, setConflictPolicy] = useState<SyncConflictPolicy>('backup');
  const [backupMode, setBackupMode] = useState<SyncBackupMode>('dir');

  // Flow state
  const [step, setStep] = useState<Step>('config');
  const [plan, setPlan] = useState<SyncPlanEntry[]>([]);
  const [summary, setSummary] = useState<SyncSummary | null>(null);
  const [progress, setProgress] = useState<{ completed: number; total: number; current: string }>({
    completed: 0,
    total: 0,
    current: '',
  });
  const [results, setResults] = useState<Array<SyncResult & { path: string }>>([]);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  // Reset state when dialog opens
  useEffect(() => {
    if (open) {
      setStep('config');
      setPlan([]);
      setSummary(null);
      setProgress({ completed: 0, total: 0, current: '' });
      setResults([]);
      setError(null);
      setTargetKey('');
      setTargetDir('');
      setConflictPolicy('backup');
      setBackupMode('dir');
    }
  }, [open]);

  const canSync = remoteProjects.length > 0 && !!targetProject;

  /** Unified sync flow: build manifest → fetch plan → execute sync. */
  const handleStartSync = async () => {
    if (!currentProject || !targetProject) return;
    setError(null);
    setStep('syncing');
    abortRef.current = new AbortController();

    try {
      // Step 1: Build manifest
      setProgress({ completed: 0, total: 0, current: 'Building manifest...' });
      const manifest = await buildManifest(
        currentProject.id,
        selectedFiles,
        selectedFolders,
      );
      if (manifest.errors.length > 0) {
        console.warn('Manifest errors:', manifest.errors);
      }

      // Step 2: Fetch plan from enterprise
      setProgress({ completed: 0, total: 0, current: 'Checking differences...' });
      const planRes = await fetchPlan(
        targetProject.id,
        manifest.items,
        targetDir || undefined,
        targetProject.sourceId,
      );
      const planEntries = planRes.entries;
      setPlan(planEntries);

      // Step 3: Execute sync
      const failedResults: Array<SyncResult & { path: string }> = [];
      const sum = await runSync(planEntries, {
        localProjectId: currentProject.id,
        remoteProjectId: targetProject.id,
        remoteSourceId: targetProject.sourceId,
        targetDir: targetDir || undefined,
        conflictPolicy,
        backupMode,
        signal: abortRef.current.signal,
        onProgress: (completed, total, result) => {
          setProgress({ completed, total, current: result.path });
          // Only track failed results to avoid memory bloat on large syncs
          if (result.error) {
            failedResults.push(result);
            // Cap at 100 failed entries to prevent unbounded growth
            if (failedResults.length > 100) failedResults.shift();
            setResults([...failedResults]);
          }
        },
      });
      setSummary(sum);
      setStep('done');
    } catch (err: any) {
      setError(err?.message || 'Sync failed');
      setStep('config');
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handleClose = () => {
    if (step === 'syncing') {
      handleCancel();
    }
    onOpenChange(false);
  };

  // Plan summary counts
  const planSummary = useMemo(() => {
    const s = { create: 0, identical: 0, conflict: 0, invalid: 0 };
    for (const e of plan) s[e.action]++;
    return s;
  }, [plan]);

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {t('desk.sync_to_cloud', 'Sync to Cloud')}
          </DialogTitle>
          <DialogDescription>
            {step === 'config' && t('desk.sync_config_desc', 'Select a cloud project and conflict policy.')}
            {step === 'syncing' && t('desk.sync_syncing_desc', 'Syncing files...')}
            {step === 'done' && t('desk.sync_done_desc', 'Sync complete.')}
          </DialogDescription>
        </DialogHeader>

        {step === 'config' && (
          <div className="space-y-4 py-2">
            {/* Target project */}
            <div className="space-y-2">
              <Label>{t('desk.sync_target_project', 'Target Cloud Project')}</Label>
              <Select
                value={targetKey}
                onValueChange={(v) => setTargetKey(v)}
                disabled={remoteProjects.length === 0}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t('desk.sync_select_project', 'Select a cloud project...')} />
                </SelectTrigger>
                <SelectContent>
                  {remoteGroups.map((group) => (
                    <SelectGroup key={group.sourceId || 'default'}>
                      <SelectLabel className="flex flex-col py-1">
                        <span className="truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                          {group.sourceLabel || group.sourceId || t('desk.project_section_cloud', 'Cloud')}
                        </span>
                        {group.sourceUrl && (
                          <span className="truncate text-[9px] font-normal normal-case tracking-normal text-gray-400">
                            {formatSourceUrl(group.sourceUrl)}
                          </span>
                        )}
                      </SelectLabel>
                      {group.projects.map((p) => (
                        <SelectItem key={projectKey(p)} value={projectKey(p)}>
                          {p.name} {p.id === 0 ? `(${t('desk.project_default_remote', 'Cloud')})` : ''}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
              {remoteProjects.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  {isRemoteAuthenticated()
                    ? t('common.no_projects', 'No projects')
                    : t('desk.sync_login_required', 'Please login to enterprise server first.')}
                </p>
              )}
            </div>

            {/* Target directory (optional) */}
            <div className="space-y-2">
              <Label>{t('desk.sync_target_dir', 'Target Subdirectory (optional)')}</Label>
              <Input
                value={targetDir}
                onChange={(e) => setTargetDir(e.target.value)}
                placeholder={t('desk.sync_target_dir_placeholder', 'e.g. docs/reports')}
              />
              <p className="text-xs text-muted-foreground">
                {t('desk.sync_target_dir_hint', 'Leave empty to preserve original relative paths.')}
              </p>
            </div>

            {/* Conflict policy */}
            <div className="space-y-2">
              <Label>{t('desk.sync_conflict_policy', 'Conflict Policy')}</Label>
              <RadioGroup
                value={conflictPolicy}
                onValueChange={(v) => setConflictPolicy(v as SyncConflictPolicy)}
              >
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="overwrite" id="policy-overwrite" />
                  <Label htmlFor="policy-overwrite" className="font-normal cursor-pointer">
                    {t('desk.sync_policy_overwrite', 'Overwrite')}
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="backup" id="policy-backup" />
                  <Label htmlFor="policy-backup" className="font-normal cursor-pointer">
                    {t('desk.sync_policy_backup', 'Backup then overwrite')}
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="skip" id="policy-skip" />
                  <Label htmlFor="policy-skip" className="font-normal cursor-pointer">
                    {t('desk.sync_policy_skip', 'Skip (keep cloud version)')}
                  </Label>
                </div>
              </RadioGroup>
            </div>

            {/* Backup mode (only when backup policy selected) */}
            {conflictPolicy === 'backup' && (
              <div className="space-y-2 pl-4">
                <Label className="text-xs">{t('desk.sync_backup_mode', 'Backup Mode')}</Label>
                <RadioGroup
                  value={backupMode}
                  onValueChange={(v) => setBackupMode(v as SyncBackupMode)}
                >
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="dir" id="backup-dir" />
                    <Label htmlFor="backup-dir" className="text-xs font-normal cursor-pointer">
                      {t('desk.sync_backup_dir', 'backups/<date>/<runId>/ (recommended)')}
                    </Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="suffix" id="backup-suffix" />
                    <Label htmlFor="backup-suffix" className="text-xs font-normal cursor-pointer">
                      {t('desk.sync_backup_suffix', 'Same directory with timestamp suffix')}
                    </Label>
                  </div>
                </RadioGroup>
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 text-sm text-destructive">
                <AlertCircle className="h-4 w-4" />
                {error}
              </div>
            )}
          </div>
        )}

        {step === 'syncing' && (
          <div className="space-y-3 py-4">
            <div className="flex items-center justify-center gap-2">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span className="text-sm">
                {progress.completed} / {progress.total}
              </span>
            </div>
            <div className="text-xs text-center text-muted-foreground truncate">
              {progress.current}
            </div>
            <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${progress.total ? (progress.completed / progress.total) * 100 : 0}%` }}
              />
            </div>
          </div>
        )}

        {step === 'done' && summary && (
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-3 gap-2 text-center text-sm">
              <div className="rounded-md bg-green-50 dark:bg-green-950/30 p-2">
                <div className="text-lg font-semibold text-green-700 dark:text-green-400">
                  {summary.created + summary.updated}
                </div>
                <div className="text-xs text-green-600 dark:text-green-500">{t('desk.sync_result_written', 'Written')}</div>
              </div>
              <div className="rounded-md bg-blue-50 dark:bg-blue-950/30 p-2">
                <div className="text-lg font-semibold text-blue-700 dark:text-blue-400">{summary.identical}</div>
                <div className="text-xs text-blue-600 dark:text-blue-500">{t('desk.sync_result_identical', 'Identical (skipped)')}</div>
              </div>
              <div className="rounded-md bg-red-50 dark:bg-red-950/30 p-2">
                <div className="text-lg font-semibold text-red-700 dark:text-red-400">{summary.failed}</div>
                <div className="text-xs text-red-600 dark:text-red-500">{t('desk.sync_result_failed', 'Failed')}</div>
              </div>
            </div>

            {summary.failed > 0 && (
              <ScrollArea className="h-[120px] rounded-md border p-2">
                <div className="space-y-1 text-xs">
                  {results
                    .filter((r) => r.error)
                    .map((r, i) => (
                      <div key={i} className="flex items-center gap-2 text-destructive">
                        <XCircle className="h-3 w-3 flex-shrink-0" />
                        <span className="truncate">{r.path}</span>
                        <span className="ml-auto text-muted-foreground">{r.error}</span>
                      </div>
                    ))}
                </div>
              </ScrollArea>
            )}
          </div>
        )}

        <DialogFooter>
          {step === 'config' && (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel', 'Cancel')}
              </Button>
              <Button onClick={handleStartSync} disabled={!canSync}>
                {t('desk.sync_start', 'Start Sync')}
              </Button>
            </>
          )}
          {step === 'syncing' && (
            <Button variant="outline" onClick={handleCancel}>
              {t('common.cancel', 'Cancel')}
            </Button>
          )}
          {step === 'done' && (
            <Button onClick={() => onOpenChange(false)}>
              {t('common.close', 'Close')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
