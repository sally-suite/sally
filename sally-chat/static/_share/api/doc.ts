import { IMessageBody } from 'chat-list/types/chat';
import { IChatWithPromptOptions, IDocService } from 'chat-list/types/api/doc';
import {
  insertText,
  insertTable,
  getSelectedText,
  registSelectEvent,
  runScript,
  insertImage,
  getDocumentContent,
  getSelectedImageInfo,
  deselect,
  insertParagraph,
  insertTitle,
  removeLineBreaks,
  openDialog,
  insertFootnote,
  setTitleStyle,
  setTitlesStyle,
  setParagraphStyle,
  setTableStyle,
  setListStyle,
  setImageStyle,
  insertFileFromBase64,
  moveCursor,
  getOoxml,
  updateOoxml,
  updateDocumentContent,
  replaceTextAndComment,
  showSidePanel,
  getDocumentStructure,
  extractImages,
} from '../add-on/doc';

import { generateDocumentReferences } from '../add-on/doc-references';
import { addEquationNumbering, batchAddEquationNumbering } from '../add-on/equation';
import { executeCommands } from '../add-on/ooxml-executor';
import { getComments, replyToComments, deleteComments } from '../add-on/doc-review';
import { getDocumentSession } from 'chat-list/utils/document-session';

class EnterpriseDocService implements IDocService {
  insertTable = insertTable;
  insertImage = insertImage;
  insertText = insertText;
  insertFileFromBase64 = insertFileFromBase64;
  insertFootnote = insertFootnote;
  generateDocumentReferences = generateDocumentReferences;
  getSelectedText = getSelectedText;
  getSelectedImageInfo = getSelectedImageInfo;
  registSelectEvent = registSelectEvent;
  runScript = runScript;
  deselect = deselect;
  insertTitle = insertTitle;
  insertParagraph = insertParagraph;
  removeLineBreaks = removeLineBreaks;
  openDialog = openDialog;
  showSidePanel = showSidePanel;
  setTitleStyle = setTitleStyle;
  setTitlesStyle = setTitlesStyle;
  setParagraphStyle = setParagraphStyle;
  setTableStyle = setTableStyle;
  setListStyle = setListStyle;
  setImageStyle = setImageStyle;
  addEquationNumbering = addEquationNumbering;
  batchAddEquationNumbering = batchAddEquationNumbering;
  getOoxml = getOoxml;
  updateOoxml = updateOoxml;
  getDocumentContent = getDocumentContent;
  getDocumentStructure = getDocumentStructure;
  updateDocumentContent = updateDocumentContent;
  moveCursor = moveCursor;
  replaceTextAndComment = replaceTextAndComment;
  executeCommands = executeCommands;
  extractImages = extractImages;
  getComments = getComments;
  replyToComments = replyToComments;
  deleteComments = deleteComments;

  translateDocByGoogle: (
    sourceLanguage: string,
    targetLanguage: string,
    mode?: 'overwrite' | 'new-sheet'
  ) => Promise<string> = async () => '';
  translateDocByGpt: (
    sourceLanguage: string,
    targetLanguage: string,
    mode?: 'overwrite' | 'new-sheet',
    style?: string
  ) => Promise<string> = async () => '';
  chatWithPrompt: (messages: IMessageBody[], options: IChatWithPromptOptions) => Promise<string> =
    async () => '';

  getDocInfo = async (): Promise<{ id: string; name: string } | null> => {
    const session = getDocumentSession();
    if (session) {
      const id = `${session.projectId}:${session.filePath}`;
      return { id, name: session.fileName };
    }
    try {
      const ascInfo = (window as any).Asc?.plugin?.info;
      const name = ascInfo?.documentTitle || ascInfo?.documentName || '';
      const id = ascInfo?.documentId || '';
      if (!id && !name) return null;
      return { id: String(id), name };
    } catch {
      return null;
    }
  };
}

export default new EnterpriseDocService();
