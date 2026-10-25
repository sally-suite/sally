/** Project member document capabilities (no DB). */
export function projectMemberOfficeCapabilities(
  role: string,
  fileIsOoEditable: boolean,
): { canEdit: boolean; canAgent: boolean } {
  const canEdit = fileIsOoEditable && (role === 'owner' || role === 'editor');
  const canAgent =
    fileIsOoEditable && (role === 'owner' || role === 'editor' || role === 'viewer');
  return { canEdit, canAgent };
}
