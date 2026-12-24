import { IMessageBody } from 'chat-list/types/chat';
import { IChatWithPromptOptions, IDocService } from 'chat-list/types/api/doc'
import {
  insertText, insertTable, getSelectedText, registSelectEvent, runScript, insertImage,
  getDocumentContent, getSelectedImageInfo, deselect, insertTitle, insertParagraph
} from '../add-on/doc'

class SheetServiceMock implements IDocService {
  insertTable = insertTable;
  insertImage = insertImage;
  insertText = insertText;
  getSelectedText = async () => {
    return 'hell world'
  };
  getDocumentContent = getDocumentContent;
  getSelectedImageInfo = getSelectedImageInfo;
  translateDocByGoogle: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet') => Promise<string>;
  translateDocByGpt: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet', style?: string) => Promise<string>;
  chatWithPrompt: (messages: IMessageBody[], options: IChatWithPromptOptions) => Promise<string>;
  registSelectEvent?: (callback: (text: string) => void) => Promise<void> = registSelectEvent;
  runScript = runScript;
  deselect = deselect;
  insertTitle = insertTitle;
  insertParagraph = insertParagraph;
}
export default new SheetServiceMock();