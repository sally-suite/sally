import { IChatBody, IChatResult, ICompletionsBody, IMessageBody } from 'chat-list/types/chat';
import { IUserOrderState } from 'chat-list/types/license';
import { IChatWithPromptOptions, ISlideItem, ISlideService } from 'chat-list/types/api/slide'
import { insertText, insertTable, getSelectedText, registSelectEvent, runScript, insertImage, getDocumentContent, getSelectedImageInfo } from '../add-on/slide'
import { isProd } from 'chat-list/utils';
import api from './index';

class SheetServiceMock implements ISlideService {
  showSidePanel: (name: string, type: string) => Promise<void>;
  generateSlide: (title: string, subTitle: string, items: ISlideItem[]) => Promise<void>;
  createPage: (title: string, text: string, list: string[], image: { src: string; width: string; height: string; }, notes: string) => Promise<void>;
  insertTable = insertTable;
  insertImage = insertImage;
  insertText = insertText;
  getSelectedText = getSelectedText;
  getDocumentContent = getDocumentContent;
  getSelectedImageInfo = getSelectedImageInfo;
  translateDocByGoogle: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet') => Promise<string>;
  translateDocByGpt: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet', style?: string) => Promise<string>;
  chatWithPrompt: (messages: IMessageBody[], options: IChatWithPromptOptions) => Promise<string>;
  registSelectEvent?: (callback: (text: string) => void) => Promise<void> = registSelectEvent;
  runScript = runScript;

}
export default new SheetServiceMock();