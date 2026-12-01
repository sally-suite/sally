/**
 * Mobile: icon-only trigger for the permission mode selector.
 * 菜单用 ui/popover（移动构建下是底部面板），不用 DropdownMenu——
 * Radix DropdownMenu 自带锚定定位，不做底部 Sheet 变体（见 docs 15.6）。
 */
import React, { useState } from 'react';
import {
  Popover, PopoverTrigger, PopoverContent,
} from 'chat-list/components/ui/popover';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from 'chat-list/components/ui/dialog';
import { Button as UIButton } from 'chat-list/components/ui/button';
import { Eye, PencilLine, ShieldAlert, ChevronDown, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { PermissionMode } from './permission-mode-util';
// 与桌面版 index.tsx 的再导出保持一致：server-agent-loop-ui 从模块根 import
// getPermissionMode，移动构建命中本文件时缺这个导出会运行时报
// "getPermissionMode is not a function"（发送消息即崩）。
export { getPermissionMode, STORAGE_KEY } from './permission-mode-util';
import { getPermissionMode, STORAGE_KEY } from './permission-mode-util';
import {
  COMPOSER_MENU_ITEM_CLASS,
  type ComposerActionPresentation,
} from 'chat-list/components/composer/composer-menu-item';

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

type PermissionModeSelectMobileProps = {
  presentation?: ComposerActionPresentation;
  menuItemClass?: string;
  onMenuAction?: () => void;
};

function PermissionModeSelectMobile(props: PermissionModeSelectMobileProps) {
  const { presentation = 'toolbar', menuItemClass, onMenuAction } = props;
  const { t } = useTranslation('agent');
  const [mode, setMode] = useState<PermissionMode>(getPermissionMode());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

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

  const triggerClass =
    presentation === 'menu'
      ? (menuItemClass ?? COMPOSER_MENU_ITEM_CLASS)
      : 'flex items-center gap-0.5 rounded-md px-1.5 py-1 text-gray-600 hover:bg-gray-100 dark:text-foreground dark:hover:bg-accent';

  return (
    <>
      <Popover
        open={menuOpen}
        onOpenChange={(next) => {
          setMenuOpen(next);
          if (next) onMenuAction?.();
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            className={triggerClass}
            title={label(current)}
            aria-label={t('permission_mode.title', 'Permission mode')}
          >
            <span className="shrink-0 [&_svg]:h-4 [&_svg]:w-4">{current.icon}</span>
            {presentation === 'menu' ? (
              <span className="flex-1 truncate text-left">{label(current)}</span>
            ) : null}
            <ChevronDown className="h-3 w-3 opacity-60 shrink-0" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-full p-0">
          <div className="py-1">
            <div className="px-3 py-2 text-sm font-semibold">
              {t('permission_mode.title', 'Permission mode')}
            </div>
            <div className="h-px bg-border" />
            {MODES.map((m) => (
              <button
                key={m.value}
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  select(m.value);
                }}
                className="flex w-full items-start gap-2 px-3 py-2 text-left active:bg-gray-100 dark:active:bg-accent"
              >
                <span className="mt-0.5">{m.icon}</span>
                <span className="flex-1">
                  <span className="block text-sm font-medium">{label(m)}</span>
                  <span className="block text-xs text-gray-500 dark:text-muted-foreground">
                    {t(`permission_mode.${m.descKey}`, m.descFallback)}
                  </span>
                </span>
                {mode === m.value && <Check className="mt-1 h-4 w-4 text-green-600" />}
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>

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

export default PermissionModeSelectMobile;
export type { PermissionMode } from './permission-mode-util';