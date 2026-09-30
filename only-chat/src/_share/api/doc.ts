import { IMessageBody } from 'chat-list/types/chat';
import { IChatWithPromptOptions, IDocService } from 'chat-list/types/api/doc'
import {
  insertText, insertTable, getSelectedText, registSelectEvent, runScript,
  insertImage, getDocumentContent, getSelectedImageInfo, deselect, insertParagraph, insertTitle,
  removeLineBreaks, openDialog, insertFootnote, setTitleStyle, setTitlesStyle, setParagraphStyle, setTableStyle,
  setListStyle, setImageStyle, insertFileFromBase64, moveCursor, getOoxml, updateOoxml,
  updateDocumentContent, replaceTextAndComment, showSidePanel, getDocumentStructure, extractImages
} from '../add-on/doc'

import { generateDocumentReferences } from '../add-on/doc-references';
import { addEquationNumbering, batchAddEquationNumbering } from '../add-on/equation';
import { executeCommands } from '../add-on/ooxml-executor';
import { getComments, replyToComments, deleteComments } from '../add-on/doc-review';
import { getLocalStore } from 'chat-list/local/local';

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
  extractImages = extractImages;
  getComments = getComments;
  replyToComments = replyToComments;
  deleteComments = deleteComments;

  // 以下为 only-chat 扩展方法（保留占位，避免破坏调用方）
  translateDocByGoogle: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet') => Promise<string> = async (_sourceLanguage, _targetLanguage, _mode) => '';
  translateDocByGpt: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet', style?: string) => Promise<string> = async (_sourceLanguage, _targetLanguage, _mode, _style) => '';
  chatWithPrompt: (messages: IMessageBody[], options: IChatWithPromptOptions) => Promise<string> = async (_messages, _options) => '';

  // OnlyOffice：插件系统页在 plugin.init 里把 args.docid 存到了 localStorage('doc-id')，
  // 面板侧从这里读回；文档名尝试从插件 info / document.title 取，拿不到就为空。
  getDocInfo = async (): Promise<{ id: string; name: string } | null> => {
    try {
      const id = getLocalStore('doc-id') || '';
      const ascInfo = (window as any).Asc?.plugin?.info;
      const name = ascInfo?.documentTitle || ascInfo?.documentName || '';
      if (!id && !name) return null;
      return { id, name };
    } catch {
      return null;
    }
  };
}

export default new DocServiceMock();
