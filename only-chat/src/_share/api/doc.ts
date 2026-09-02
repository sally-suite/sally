import { IMessageBody } from 'chat-list/types/chat';
import { IChatWithPromptOptions, IDocService } from 'chat-list/types/api/doc'
import {
  insertText, insertTable, getSelectedText, registSelectEvent, runScript,
  insertImage, getDocumentContent, getSelectedImageInfo, deselect, insertParagraph, insertTitle,
  removeLineBreaks, openDialog, insertFootnote, setTitleStyle, setTitlesStyle, setParagraphStyle, setTableStyle,
  setListStyle, setImageStyle, insertFileFromBase64, moveCursor, getOoxml, updateOoxml,
  updateDocumentContent, replaceTextAndComment, showSidePanel, getDocumentStructure
} from '../add-on/doc'

import { generateDocumentReferences } from '../add-on/doc-references';
import { addEquationNumbering, batchAddEquationNumbering } from '../add-on/equation';
import { executeCommands } from '../add-on/ooxml-executor';
import { getComments, replyToComments, deleteComments } from '../add-on/doc-review';

class DocServiceMock implements IDocService {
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
  getComments = getComments;
  replyToComments = replyToComments;
  deleteComments = deleteComments;

  // 以下为 only-chat 扩展方法（保留占位，避免破坏调用方）
  translateDocByGoogle: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet') => Promise<string> = async (_sourceLanguage, _targetLanguage, _mode) => '';
  translateDocByGpt: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet', style?: string) => Promise<string> = async (_sourceLanguage, _targetLanguage, _mode, _style) => '';
  chatWithPrompt: (messages: IMessageBody[], options: IChatWithPromptOptions) => Promise<string> = async (_messages, _options) => '';
}

export default new DocServiceMock();
