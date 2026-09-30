import { IMessageBody } from 'chat-list/types/chat';
import { IChatWithPromptOptions, IDocService } from 'chat-list/types/api/doc'
import {
  insertText, insertTable, getSelectedText, registSelectEvent, runScript,
  insertImage, getDocumentContent, getSelectedImageInfo, deselect, insertParagraph, insertTitle,
  removeLineBreaks, openDialog, insertFootnote, setTitleStyle, setTitlesStyle, setParagraphStyle, setTableStyle, setImageStyle, insertFileFromBase64,
  moveCursor, getOoxml, updateOoxml, updateDocumentContent, replaceTextAndComment, getCurrentCursorStyle, getDocumentStructure
} from '../add-on/doc'

import { generateDocumentReferences } from '../add-on/doc-references';

import { addEquationNumbering, batchAddEquationNumbering } from '../add-on/equation'
import { executeCommands, extractImages } from '../add-on/ooxml-executor';
import { getComments, replyToComments, deleteComments } from '../add-on/doc-review';

class DocServiceMock implements IDocService {
  insertTable = insertTable;
  insertImage = insertImage;
  insertText = insertText;
  insertFileFromBase64 = insertFileFromBase64;
  insertFootnote = insertFootnote;
  generateDocumentReferences = generateDocumentReferences
  getSelectedText = getSelectedText;
  getSelectedImageInfo = getSelectedImageInfo;
  registSelectEvent?: (callback: (text: string) => void) => Promise<void> = registSelectEvent;
  runScript = runScript;
  deselect = deselect;
  insertTitle = insertTitle;
  insertParagraph = insertParagraph;
  removeLineBreaks = removeLineBreaks;
  openDialog = openDialog;
  setTitleStyle = setTitleStyle;
  setTitlesStyle = setTitlesStyle;
  setParagraphStyle = setParagraphStyle;
  setTableStyle = setTableStyle;
  // setListStyle = setListStyle;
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

  // Office.js 没有稳定的文档 id，用 document.url（SharePoint/OneDrive 地址）
  // 充当 id；本地未保存文件 url 为空，返回 null。
  getDocInfo = async (): Promise<{ id: string; name: string } | null> => {
    try {
      const url = (window as any).Office?.context?.document?.url || '';
      if (!url) return null;
      let name = '';
      try {
        const last = decodeURIComponent(url.split('?')[0].split('/').pop() || '');
        if (last && last.includes('.')) name = last;
      } catch {
        // ignore decode errors
      }
      return { id: url, name };
    } catch {
      return null;
    }
  };
}

export default new DocServiceMock();