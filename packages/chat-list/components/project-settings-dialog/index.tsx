import React, { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import userApi from '@api/user';
import { IProject } from 'chat-list/types/api/user';
import { Button } from 'chat-list/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from 'chat-list/components/ui/dialog';
import { Input } from 'chat-list/components/ui/input';
import { Label } from 'chat-list/components/ui/label';
import { useAlert } from 'chat-list/components/ui/use-alert';
import ProjectMembersSettingsEnter from 'chat-list/components/project-members-settings/index';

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
  const [accessMeta, setAccessMeta] = useState<{
    accessRole?: string;
    ownerEmail?: string;
    shared?: boolean;
  }>({});

  // Refresh member ACL fields once per open — do not call setCurrentProject here
  // (unstable setter + object identity would retrigger file list effects).
  useEffect(() => {
    if (!open || !project) return;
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

  if (!project) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('common.project_settings', 'Project Settings')}</DialogTitle>
          <DialogDescription>
            {t(
              'common.edit_project_desc_enterprise',
              'Rename the project and invite collaborators. Files are stored on the server workspace for this project.',
            )}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSave} className="space-y-4 py-2">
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

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel', 'Cancel')}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('common.save', 'Save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default EnterpriseProjectSettingsDialog;
