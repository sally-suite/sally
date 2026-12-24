import React, { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import userApi from '@api/user';
import api from '@api/index';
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
import ProjectMembersSettingsEnter from 'chat-list/components/project-members-settings/index';
import { sidebarProjectHomePath } from 'chat-list/utils/sidebar-project-path';
import { cn } from 'chat-list/lib/utils';
import { applyProjectBackendScope } from 'chat-list/service/backend-scope';

export interface EnterpriseProjectSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: IProject | null;
  setCurrentProject?: (p: IProject) => void;
  setProjects?: (list: IProject[]) => void;
  // Full project-list reload (merges local + enterprise sources in the desk
  // client). Prefer this over replacing state with a single source's list.
  reloadProjects?: () => Promise<unknown>;
}

/**
 * Enterprise project settings: rename + invite members. Storage path is server-managed (not editable).
 */
const EnterpriseProjectSettingsDialog: React.FC<EnterpriseProjectSettingsDialogProps> = ({
  open,
  onOpenChange,
  project,
  setCurrentProject,
  setProjects,
  reloadProjects,
}) => {
  const { t } = useTranslation(['base']);
  const { showAlert } = useAlert();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const navigate = useNavigate();
  const [accessMeta, setAccessMeta] = useState<{
    accessRole?: string;
    ownerEmail?: string;
    shared?: boolean;
  }>({});

  // Refresh member ACL fields once per open — do not call setCurrentProject here
  // (unstable setter + object identity would retrigger file list effects).
  useEffect(() => {
    if (!open || !project) return;
    applyProjectBackendScope(project);
    setName(project.name || '');
    const base = project as IProject & {
      accessRole?: string;
      ownerEmail?: string;
      shared?: boolean;
    };
    setAccessMeta({
      accessRole: base.accessRole,
      ownerEmail: base.ownerEmail ?? project.email,
      shared: base.shared,
    });
    if (project.id <= 0) return;

    let cancelled = false;
    void userApi
      .getProjects()
      .then((list) => {
        if (cancelled) return;
        const match = (list || []).find((p) => p.id === project.id) as
          | (IProject & { accessRole?: string; ownerEmail?: string; shared?: boolean })
          | undefined;
        if (match) {
          setAccessMeta({
            accessRole: match.accessRole,
            ownerEmail: match.ownerEmail ?? match.email,
            shared: match.shared,
          });
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [open, project?.id]);

  const onSave = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!project || !name.trim()) return;
      setSaving(true);
      try {
        const updated = await userApi.updateProject({
          id: project.id,
          name: name.trim(),
        });
        const renamed: IProject = {
          ...project,
          ...(updated || {}),
          name: name.trim(),
        };
        if (reloadProjects) {
          // Reload the merged list; replacing it with getProjects() would drop
          // every source except whichever one the active scope points at.
          await reloadProjects();
          if (setCurrentProject) setCurrentProject(renamed);
        } else {
          try {
            const list = await userApi.getProjects();
            if (setProjects) setProjects(list || []);
            const match = (list || []).find((p) => p.id === project.id);
            if (setCurrentProject) setCurrentProject(match || renamed);
          } catch {
            if (setCurrentProject) setCurrentProject(renamed);
          }
        }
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
    [project, name, setCurrentProject, setProjects, reloadProjects, onOpenChange, showAlert, t],
  );

  const isOwner =
    accessMeta.accessRole === 'owner' ||
    (accessMeta.shared !== true &&
      accessMeta.accessRole !== 'editor' &&
      accessMeta.accessRole !== 'viewer');

  const normalizeProjectList = useCallback(
    (list: IProject[]) => {
      const filtered = (list || []).filter((p) => p.id !== 0);
      const defaultProject: IProject = {
        id: 0,
        name: t('common.default_project', 'Default Project'),
        email: '',
        storage: 'local',
        path: '',
      };
      return [defaultProject, ...filtered];
    },
    [t],
  );

  const fetchDefaultProjectPath = useCallback(async (): Promise<string> => {
    try {
      const res = await api.fileProjectPath({ projectId: 0 });
      return res?.path ?? '';
    } catch {
      return '';
    }
  }, []);

  const onRemoveProject = useCallback(() => {
    if (!project || project.id <= 0 || !isOwner || removing) return;
    showAlert({
      title: t('common.confirm_remove_project_title', 'Remove Project'),
      description: t('common.confirm_remove_project', 'Are you sure you want to remove this project?'),
      confirmText: t('common.remove', 'Remove'),
      cancelText: t('common.cancel', 'Cancel'),
      onConfirm: async () => {
        setRemoving(true);
        try {
          await userApi.removeProject(project.id);
          if (reloadProjects) {
            await reloadProjects();
          }
          onOpenChange(false);
          // Desk passes reloadProjects only; enter also passes setProjects for list + navigation.
          if (!setProjects) return;
          const list = await userApi.getProjects();
          const normalizedList = normalizeProjectList(list || []);
          setProjects(normalizedList);
          if (normalizedList.length > 0 && setCurrentProject) {
            let target = normalizedList[0];
            if (target.id === 0 && !target.path) {
              const realPath = await fetchDefaultProjectPath();
              target = { ...target, path: realPath };
            }
            setCurrentProject(target);
            window.dispatchEvent(new CustomEvent('project_changed', { detail: target }));
            navigate(sidebarProjectHomePath(target), { replace: true });
          }
        } catch (error) {
          console.error('Failed to remove project:', error);
        } finally {
          setRemoving(false);
        }
      },
    });
  }, [
    project,
    isOwner,
    removing,
    showAlert,
    t,
    reloadProjects,
    setProjects,
    normalizeProjectList,
    onOpenChange,
    setCurrentProject,
    fetchDefaultProjectPath,
    navigate,
  ]);

  if (!project) return null;

  const canRemoveProject = project.id > 0 && isOwner;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[480px]">
        <DialogHeader className="shrink-0 border-b px-6 py-4 pr-12 text-left">
          <DialogTitle>{t('common.project_settings', 'Project Settings')}</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSave} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
            <div className="space-y-1">
              <Label htmlFor="edit-name" className="text-sm font-medium">
                {t('common.project_name', 'Project Name')} <span className="text-red-500">*</span>
              </Label>
              <Input
                id="edit-name"
                value={name}
                onChange={(ev) => setName(ev.target.value)}
                placeholder={t('common.project_name_placeholder', 'My Great Project')}
                required
              />
            </div>

            <ProjectMembersSettingsEnter
              open={open}
              projectId={project.id}
              accessRole={accessMeta.accessRole}
              ownerEmail={accessMeta.ownerEmail}
              shared={accessMeta.shared}
            />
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

export default EnterpriseProjectSettingsDialog;
