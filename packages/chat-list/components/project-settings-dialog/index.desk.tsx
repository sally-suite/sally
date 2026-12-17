import React, { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import userApi from '@api/user';
import { IProject } from 'chat-list/types/api/user';
import { Button } from 'chat-list/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from 'chat-list/components/ui/dialog';
import { Input } from 'chat-list/components/ui/input';
import { Label } from 'chat-list/components/ui/label';
import { useAlert } from 'chat-list/components/ui/use-alert';
import { withLocalScope } from 'chat-list/service/backend-scope';
import { isDefaultProject } from 'chat-list/utils/chat-project-path';
import { cn } from 'chat-list/lib/utils';

export interface DeskProjectSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: IProject | null;
  setCurrentProject?: (p: IProject) => void;
  reloadProjects?: () => Promise<unknown>;
}

/** Desk local project: rename (+ optional path) and remove from sidebar / file list. */
const DeskProjectSettingsDialog: React.FC<DeskProjectSettingsDialogProps> = ({
  open,
  onOpenChange,
  project,
  setCurrentProject,
  reloadProjects,
}) => {
  const { t } = useTranslation(['base']);
  const { showAlert } = useAlert();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    if (!open || !project) return;
    setName(project.name || '');
  }, [open, project?.id, project?.name]);

  const onSave = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!project || !name.trim()) return;
      setSaving(true);
      try {
        const updated = await withLocalScope(() =>
          userApi.updateProject({
            id: project.id,
            name: name.trim(),
            path: project.path || '',
          }),
        );
        await reloadProjects?.();
        const renamed: IProject = {
          ...project,
          ...(updated || {}),
          name: name.trim(),
        };
        if (setCurrentProject) setCurrentProject(renamed);
        onOpenChange(false);
      } catch (error) {
        console.error('Failed to update project:', error);
        showAlert({
          title: t('common.update_project_failed', 'Update Failed'),
          description: t('common.update_project_failed_desc', 'Failed to update project settings. Please try again.'),
          confirmText: t('common.got_it', 'Got it'),
        });
      } finally {
        setSaving(false);
      }
    },
    [project, name, setCurrentProject, reloadProjects, onOpenChange, showAlert, t],
  );

  const onRemoveProject = useCallback(() => {
    if (!project || isDefaultProject(project) || removing) return;
    showAlert({
      title: t('common.confirm_remove_project_title', 'Remove Project'),
      description: t('common.confirm_remove_project', 'Are you sure you want to remove this project?'),
      confirmText: t('common.remove', 'Remove'),
      cancelText: t('common.cancel', 'Cancel'),
      onConfirm: async () => {
        setRemoving(true);
        try {
          await withLocalScope(() => userApi.removeProject(project.id));
          await reloadProjects?.();
          onOpenChange(false);
        } catch (error) {
          console.error('Failed to remove project:', error);
        } finally {
          setRemoving(false);
        }
      },
    });
  }, [project, removing, showAlert, t, reloadProjects, onOpenChange]);

  if (!project) return null;

  const canRemoveProject = !isDefaultProject(project);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[480px]">
        <DialogHeader className="shrink-0 border-b px-6 py-4 pr-12 text-left">
          <DialogTitle>{t('common.project_settings', 'Project Settings')}</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSave} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
            <div className="space-y-1">
              <Label htmlFor="desk-edit-name" className="text-sm font-medium">
                {t('common.project_name', 'Project Name')} <span className="text-red-500">*</span>
              </Label>
              <Input
                id="desk-edit-name"
                value={name}
                onChange={(ev) => setName(ev.target.value)}
                placeholder={t('common.project_name_placeholder', 'My Great Project')}
                required
              />
            </div>
          </div>

          <DialogFooter
            className={cn(
              'shrink-0 gap-2 border-t bg-background px-6 py-4',
              'flex-col sm:flex-row sm:items-center',
              canRemoveProject ? 'sm:justify-between' : 'sm:justify-end',
            )}
          >
            {canRemoveProject && (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={removing || saving}
                className="w-full sm:w-auto"
                onClick={() => onRemoveProject()}
              >
                {removing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t('common.remove_project', 'Remove project')}
              </Button>
            )}
            <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel', 'Cancel')}
              </Button>
              <Button type="submit" disabled={saving || removing}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t('common.save', 'Save')}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default DeskProjectSettingsDialog;