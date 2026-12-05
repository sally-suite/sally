import type { IChatPlugin } from 'chat-list/types/plugin';
import type { OoDocumentKind } from 'chat-list/utils/oo-document-kind';
import docAgent from './doc';
import sheetAgent from './sheet';
import slideAgent from './slide';

export { DOCUMENT_AGENT_ACTION } from './constants';

const byKind: Record<OoDocumentKind, IChatPlugin> = {
  doc: docAgent,
  sheet: sheetAgent,
  slide: slideAgent,
};

export function getDocumentAgentPlugin(kind: OoDocumentKind): IChatPlugin {
  return byKind[kind] || docAgent;
}

export function getDocumentAgentPlugins(kind: OoDocumentKind): IChatPlugin[] {
  return [getDocumentAgentPlugin(kind)];
}

export { docAgent, sheetAgent, slideAgent };
