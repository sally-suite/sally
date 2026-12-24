import React, { useMemo } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useProjectStore } from 'chat-list/store/chat-core/project-store';
import useProjectSourcePlugins from 'chat-list/hook/useProjectSourcePlugins';
import { getProjectSourcePlugin } from 'chat-list/project-sources/registry';
import { findProjectSourcePlugin } from 'chat-list/project-sources/store';
import { projectRefFromProject } from 'chat-list/project-sources/project-ref';
import { useWorkspacePreview } from 'chat-list/workspace-preview/context';
import { joinProjectHomePath } from 'chat-list/utils/chat-project-path';
import { ProjectWorkspaceShell } from './project-workspace-main';

const PLUGIN_LIBRARY_SIDEBAR_WIDTH_KEY = 'sally-plugin-library-sidebar-width';

function PluginLibrarySidebar({
    instanceId,
    onClose,
}: {
    instanceId: string;
    onClose: () => void;
}) {
    const currentProject = useProjectStore((s) => s.currentProject);
    const preview = useWorkspacePreview();
    const projectRef = projectRefFromProject(currentProject || undefined);

    const instance = useMemo(() => {
        if (!projectRef) return null;
        return findProjectSourcePlugin(projectRef, instanceId);
    }, [projectRef, instanceId]);

    if (!currentProject || !instance || !instance.enabled) {
        return null;
    }

    const plugin = getProjectSourcePlugin(instance.typeId);
    if (!plugin) return null;

    const Panel = plugin.LibraryPanel;
    return (
        <Panel
            project={currentProject}
            instance={instance}
            onClose={onClose}
            onOpenProjectFilePreview={preview.openProjectFilePreview}
            previewLoadingPath={preview.previewLoadingPath}
        />
    );
}

/**
 * `/source/:instanceId` — optional project content plugin (wiki, zotero, …).
 */
export default function PluginLibraryWorkspace() {
    const { instanceId: rawId } = useParams<{ instanceId: string }>();
    const instanceId = rawId ? decodeURIComponent(rawId) : '';
    const navigate = useNavigate();
    const location = useLocation();
    const currentProject = useProjectStore((s) => s.currentProject);
    const { projectRef, plugins } = useProjectSourcePlugins();

    const projectHome = location.pathname.replace(/\/source\/[^/]+$/, '') || '/';
    const instance = projectRef
        ? plugins.find((p) => p.id === instanceId) ?? findProjectSourcePlugin(projectRef, instanceId)
        : undefined;

    if (!instanceId || !currentProject) {
        return <Navigate to="/" replace />;
    }

    if (!instance || !instance.enabled) {
        const fallback = joinProjectHomePath(projectHome.replace(/\/$/, '') || '/', 'files');
        return <Navigate to={fallback} replace />;
    }

    if (!getProjectSourcePlugin(instance.typeId)) {
        return <Navigate to={projectHome} replace />;
    }

    return (
        <ProjectWorkspaceShell
            sidebarStorageKey={PLUGIN_LIBRARY_SIDEBAR_WIDTH_KEY}
            editorOpenMode="external"
            sidebar={(
                <PluginLibrarySidebar
                    instanceId={instanceId}
                    onClose={() => navigate(projectHome)}
                />
            )}
        />
    );
}