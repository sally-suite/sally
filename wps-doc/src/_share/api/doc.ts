import { IDocService } from 'chat-list/types/api/doc'
import {
  insertText, insertTable, getSelectedText, registSelectEvent, runScript, insertImage, getDocumentContent,
  getSelectedImageInfo, deselect, insertParagraph, insertTitle,
  removeLineBreaks, openDialog, insertFootnote, showSidePanel, insertFileFromBase64
} from '../add-on/doc'

import { addEquationNumbering, batchAddEquationNumbering } from '../add-on/equation'

class DocService implements IDocService {
  insertTable = insertTable;
  insertImage = insertImage;
  insertText = insertText;
  insertFileFromBase64 = insertFileFromBase64;
  insertFootnote = insertFootnote;
  getSelectedText = getSelectedText;
  getDocumentContent = getDocumentContent;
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
}
export default new DocService();