function isHtmlPath(path: string): boolean {
    const ext = path.split('?')[0].split('.').pop()?.toLowerCase() || '';
    return ext === 'html' || ext === 'htm';
}

export function resolveProjectId(project: { id?: unknown } | null | undefined): number | null {
    if (project == null) return null;
    const id = typeof project.id === 'number' ? project.id : Number(project.id);
    if (!Number.isFinite(id) || id < 0) return null;
    return id;
}

export function resolveHtmlWorkspacePreview(
    project: { id?: unknown; sourceId?: string; backend?: string; deviceId?: string } | null | undefined,
    previewPath: string | undefined,
): { projectId: number; filePath: string; sourceId?: string; deviceId?: string } | null {
    const path = previewPath?.split('?')[0] || '';
    if (!path || !isHtmlPath(path)) return null;
    const projectId = resolveProjectId(project);
    if (projectId === null) return null;
    const sourceId = typeof project?.sourceId === 'string' ? project.sourceId : undefined;
    // 电脑端项目：HTML 必须经云中转取回，projectId 单独用会打企业服的 /workspace 而 404
    const deviceId = project?.backend === 'desktop' && project.deviceId ? project.deviceId : undefined;
    return { projectId, filePath: path, sourceId, deviceId };
}

export { isHtmlPath };