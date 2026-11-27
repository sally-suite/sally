/**
 * Permission mode selector (DeepSeek Harness ui-permission-presets port):
 * a composer dropdown bundling sandbox scope with an approval policy.
 * - read-only (仅可查看): non-read-only shell commands are rejected outright
 * - workspace-write (工作区内修改): writes inside the workspace ask for approval
 * - full-access (完全权限): everything runs without approval (hard safety
 *   blocklist still applies); selecting it requires a risk acknowledgement
 *
 * The choice persists in localStorage and is read per run start by the agent
 * loop client (getPermissionMode); a running run is not affected by switching.
 * @module components/permission-mode-select
 */

import React, { useState } from 'react';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuSeparator, DropdownMenuLabel,
} from 'chat-list/components/ui/dropdown-menu';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from 'chat-list/components/ui/dialog';
import { Button as UIButton } from 'chat-list/components/ui/button';
import { Eye, PencilLine, ShieldAlert, ChevronDown, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export type PermissionMode = 'read-only' | 'workspace-write' | 'full-access';

const STORAGE_KEY = 'sally-permission-mode';

/** Current persisted mode; falls back to 'workspace-write' (Harness default). */
export function getPermissionMode(): PermissionMode {
  const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
  return raw === 'read-only' || raw === 'full-access' ? raw : 'workspace-write';
}

const MODES: {
  value: PermissionMode;
  icon: JSX.Element;
  labelKey: string; fallback: string;
  descKey: string; descFallback: string;
}[] = [
  {
    value: 'read-only', icon: <Eye className="h-4 w-4" />,
    labelKey: 'read_only', fallback: 'Read only',
    descKey: 'read_only_desc', descFallback: 'View workspace files; writes and shell mutations are rejected',
  },
  {
    value: 'workspace-write', icon: <PencilLine className="h-4 w-4" />,
    labelKey: 'workspace_write', fallback: 'Workspace write',
    descKey: 'workspace_write_desc', descFallback: 'Edit the workspace; risky shell commands ask for approval',
  },
  {
    value: 'full-access', icon: <ShieldAlert className="h-4 w-4" />,
    labelKey: 'full_access', fallback: 'Full access',
    descKey: 'full_access_desc', descFallback: 'Run anything without approval — only for trusted tasks',
  },
];

function PermissionModeSelect() {
  const { t } = useTranslation('agent');
  const [mode, setMode] = useState<PermissionMode>(getPermissionMode());
  const [confirmOpen, setConfirmOpen] = useState(false);

  const label = (m: { labelKey: string; fallback: string }) =>
    t(`permission_mode.${m.labelKey}`, m.fallback);

  const apply = (value: PermissionMode) => {
    setMode(value);
    try { localStorage.setItem(STORAGE_KEY, value); } catch { /* private mode */ }
  };

  const select = (value: PermissionMode) => {
    if (value === mode) return;
    if (value === 'full-access') {
      setConfirmOpen(true);
    } else {
      apply(value);
    }
  };

  const current = MODES.find((m) => m.value === mode) ?? MODES[1];

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-gray-600 hover:bg-gray-100 dark:text-foreground dark:hover:bg-accent"
            title={t('permission_mode.title', 'Permission mode')}
          >
            <span className="shrink-0">{current.icon}</span>
            <span className="truncate whitespace-nowrap">{label(current)}</span>
            <ChevronDown className="h-3 w-3 opacity-60 shrink-0" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-72">
          <DropdownMenuLabel>{t('permission_mode.title', 'Permission mode')}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {MODES.map((m) => (
            <DropdownMenuItem key={m.value} onSelect={() => select(m.value)} className="flex items-start gap-2 py-2">
              <span className="mt-0.5">{m.icon}</span>
              <span className="flex-1">
                <span className="block text-sm font-medium">{label(m)}</span>
                <span className="block text-xs text-gray-500 dark:text-muted-foreground">
                  {t(`permission_mode.${m.descKey}`, m.descFallback)}
                </span>
              </span>
              {mode === m.value && <Check className="mt-1 h-4 w-4 text-green-600" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Risk acknowledgement for full access, mirroring Harness ui-permission-presets */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-red-600" />
              {t('permission_mode.full_access_confirm_title', 'Enable full access?')}
            </DialogTitle>
            <DialogDescription>
              {t('permission_mode.full_access_confirm_desc',
                'In this mode the agent runs any shell command and edits any file without asking for approval. Safety-critical commands (sudo, rm -rf /, etc.) are still blocked. Only enable it for tasks you trust.')}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <UIButton variant="outline" onClick={() => setConfirmOpen(false)}>
              {t('permission_mode.cancel', 'Cancel')}
            </UIButton>
            <UIButton
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => { apply('full-access'); setConfirmOpen(false); }}
            >
              {t('permission_mode.full_access_confirm_ok', 'I understand, enable')}
            </UIButton>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default PermissionModeSelect;
