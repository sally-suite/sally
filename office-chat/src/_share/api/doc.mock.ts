import { IMessageBody } from 'chat-list/types/chat';
import { IChatWithPromptOptions, IDocService } from 'chat-list/types/api/doc'
import {
  insertText, insertTable, getSelectedText, registSelectEvent, runScript,
  insertImage, getDocumentContent, getSelectedImageInfo, deselect, insertParagraph, insertTitle,
  removeLineBreaks, openDialog, insertFootnote, setTitleStyle, setParagraphStyle, setTableStyle, setImageStyle, insertFileFromBase64,
  moveCursor, getOoxml, updateOoxml, updateDocumentContent, replaceTextAndComment
} from '../add-on/doc'

// import { setListStyleByLevel, setListStyle } from '../add-on/doc-style';

import { generateDocumentReferences } from '../add-on/doc-references';

import { addEquationNumbering, batchAddEquationNumbering } from '../add-on/equation'
import { executeCommands } from '../add-on/ooxml-executor';
import { getComments, replyToComments } from '../add-on/doc-review';

class DocServiceMock implements IDocService {
  insertTable = insertTable;
  insertImage = insertImage;
  insertText = insertText;
  insertFileFromBase64 = insertFileFromBase64;
  insertFootnote = insertFootnote;
  generateDocumentReferences = generateDocumentReferences
  getSelectedText = getSelectedText;
  getSelectedImageInfo = getSelectedImageInfo;
  translateDocByGoogle: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet') => Promise<string>;
  translateDocByGpt: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet', style?: string) => Promise<string>;
  chatWithPrompt: (messages: IMessageBody[], options: IChatWithPromptOptions) => Promise<string>;
  registSelectEvent?: (callback: (text: string) => void) => Promise<void> = registSelectEvent;
  runScript = runScript;
  deselect = deselect;
  insertTitle = insertTitle;
  insertParagraph = insertParagraph;
  removeLineBreaks = removeLineBreaks;
  openDialog = openDialog;
  setTitleStyle = setTitleStyle;
  setParagraphStyle = setParagraphStyle;
  setTableStyle = setTableStyle;
  // setListStyle = setListStyle;
  setImageStyle = setImageStyle;
  addEquationNumbering = addEquationNumbering;
  batchAddEquationNumbering = batchAddEquationNumbering;

  getOoxml = getOoxml;
  updateOoxml = updateOoxml;
  getDocumentContent = getDocumentContent;
  updateDocumentContent = updateDocumentContent;

  moveCursor = moveCursor;

  replaceTextAndComment = replaceTextAndComment;

  executeCommands = executeCommands;

  getComments = getComments;
  replyToComments = replyToComments;
}
export default new DocServiceMock();