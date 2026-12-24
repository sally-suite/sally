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
} from '../src/doc';
import { generateDocumentReferences } from '../src/doc-references';
import { addEquationNumbering, batchAddEquationNumbering } from '../src/equation';
import { executeCommands } from '../src/ooxml-executor';
import { getComments, replyToComments, deleteComments } from '../src/doc-review';

export type CreateOnlyOfficeDocServiceOptions = {
  getDocInfo: () => Promise<{ id: string; name: string } | null>;
};

export function createOnlyOfficeDocService(options: CreateOnlyOfficeDocServiceOptions): IDocService {
  const { getDocInfo } = options;
  class OnlyOfficeDocService implements IDocService {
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
      _sourceLanguage: string,
      _targetLanguage: string,
      _mode?: 'overwrite' | 'new-sheet'
    ) => Promise<string> = async () => '';
    translateDocByGpt: (
      _sourceLanguage: string,
      _targetLanguage: string,
      _mode?: 'overwrite' | 'new-sheet',
      _style?: string
    ) => Promise<string> = async () => '';
    chatWithPrompt: (messages: IMessageBody[], options: IChatWithPromptOptions) => Promise<string> =
      async () => '';

    getDocInfo = getDocInfo;
  }
  return new OnlyOfficeDocService();
}
