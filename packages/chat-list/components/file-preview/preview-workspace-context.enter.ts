/** Set by AttachmentPreview (enterprise) for HTML workspace iframe preview. */
export type WorkspacePreviewContext = {
  projectId: number;
  filePath: string;
};

let active: WorkspacePreviewContext | null = null;

export function setWorkspacePreviewContext(ctx: WorkspacePreviewContext | null) {
  active = ctx;
}

export function getWorkspacePreviewContext(): WorkspacePreviewContext | null {
  return active;
}
