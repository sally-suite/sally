import { IChatBody, IChatResult, ICompletionsBody } from 'chat-list/types/chat';
import { IDocService } from 'chat-list/types/api/doc';
import { isProd } from 'chat-list/utils';
import { insertText, insertImage, insertTable, getSelectedText, registSelectEvent, runScript } from '../add-on/doc'
import api from '.';

class SheetServiceMock implements IDocService {
  insertImage = insertImage;
  showSidePanel: (name: string, type: string) => Promise<void>;
  getDocumentContent = async () => {
    return 'test'
  }
  registSelectEvent = async (...args: any) => {
    console.log(args)
  }
  getSelectedText = getSelectedText;
  insertTable = async (value: string[][]) => {
    return;
  };
  insertText = insertText;
  runScript = async (value: string) => {
    return;
  };
}
export default new SheetServiceMock();