import { IDocService } from 'chat-list/types/api/doc'
import {
  insertText, insertTable, getSelectedText, registSelectEvent, runScript, insertImage, getDocumentContent,
  getSelectedImageInfo, deselect, insertParagraph, insertTitle,
  removeLineBreaks, openDialog, insertFootnote, showSidePanel, insertFileFromBase64,
  updateDocumentContent, updateOoxml, getOoxml, replaceTextAndComment,
  getDocumentStructure,
  setTitleStyle, setParagraphStyle, setTableStyle, setListStyle, setImageStyle,
  extractImages
} from '../add-on/doc'

import { addEquationNumbering, batchAddEquationNumbering } from '../add-on/equation'
import { executeCommands } from '../add-on/ooxml-executor';
import { getComments, replyToComments, deleteComments } from '../add-on/doc-review';

class DocService implements IDocService {
  insertTable = insertTable;
  insertImage = insertImage;
  insertText = insertText;
  insertFileFromBase64 = insertFileFromBase64;
  insertFootnote = insertFootnote;
  getSelectedText = getSelectedText;
  getSelectedImageInfo = getSelectedImageInfo;
  registSelectEvent?: (callback: (text: string) => void) => Promise<void> = registSelectEvent;
  runScript = runScript;
  deselect = deselect;
  insertTitle = insertTitle;
  insertParagraph = insertParagraph;
  removeLineBreaks = removeLineBreaks;
  openDialog = openDialog;
  showSidePanel = showSidePanel;
  addEquationNumbering = addEquationNumbering;
  batchAddEquationNumbering = batchAddEquationNumbering;

  getOoxml = getOoxml;
  updateOoxml = updateOoxml;
  extractImages = extractImages;
  getDocumentContent = getDocumentContent;
  updateDocumentContent = updateDocumentContent;

  replaceTextAndComment = replaceTextAndComment;
  getDocumentStructure = getDocumentStructure;
  setTitleStyle = setTitleStyle;
  setParagraphStyle = setParagraphStyle;
  setTableStyle = setTableStyle;
  setListStyle = setListStyle;
  setImageStyle = setImageStyle;
  executeCommands = executeCommands;

  getComments = getComments;
  replyToComments = replyToComments;
  deleteComments = deleteComments;

  // WPS：FullName（本地路径或云端地址）作为 id，Name 作为展示名。
  getDocInfo = async (): Promise<{ id: string; name: string } | null> => {
    try {
      const doc = (window as any).Application?.ActiveDocument;
      if (!doc) return null;
      const name = doc.Name || '';
      const id = doc.FullName || name;
      if (!id) return null;
      return { id, name };
    } catch {
      return null;
    }
  };
}
export default new DocService();