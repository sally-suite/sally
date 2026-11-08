import { render as renderDoc } from 'chat-list/apps/doc';
import { render as renderSheet } from 'chat-list/apps/sheet';
import { render as renderSlide } from 'chat-list/apps/slide';

export type OnlyOfficeEditorType = 'word' | 'cell' | 'slide';
export type OnlyOfficeDocType = 'doc' | 'sheet' | 'slide';

export function getOnlyOfficeEditorType(): OnlyOfficeEditorType {
  try {
    const t = (window as any).Asc?.plugin?.info?.editorType;
    if (t === 'cell' || t === 'slide' || t === 'word') return t;
  } catch {
    /* ignore */
  }
  return 'word';
}

export function editorTypeToDocType(editorType: OnlyOfficeEditorType): OnlyOfficeDocType {
  if (editorType === 'cell') return 'sheet';
  if (editorType === 'slide') return 'slide';
  return 'doc';
}

export function getCurrentOnlyOfficeDocType(): OnlyOfficeDocType {
  return editorTypeToDocType(getOnlyOfficeEditorType());
}

export function renderForCurrentEditor(): void {
  const docType = getCurrentOnlyOfficeDocType();
  if (docType === 'sheet') {
    renderSheet();
    return;
  }
  if (docType === 'slide') {
    renderSlide();
    return;
  }
  renderDoc();
}

export function isWordEditor(): boolean {
  return getOnlyOfficeEditorType() === 'word';
}
