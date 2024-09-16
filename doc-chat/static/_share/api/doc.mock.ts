import { IChatBody, IChatResult, ICompletionsBody } from 'chat-list/types/chat';
import { IDocService } from 'chat-list/types/api/doc';
import { isProd } from 'chat-list/utils';
import api from '.';

class SheetServiceMock implements IDocService {
  getSelectedText = async () => {
    return 'the Users table stores information about each user, such as their username, email, and password. The Tasks table stores information about each task, including its title, description, due date, and status.'
  }
  insertTable = async (value: string[][]) => {
    return;
  };
  insertText = async (value: string) => {
    return;
  };
  insertImage = async (value: string, width: number, height: number, altTitle: string, altDescription: string) => {
    return;
  };
  getDocumentContent = async (value: string) => {
    return 'the Users table stores information about each user, such as their username, email, and password. The Tasks table stores information about each task, including its title, description, due date, and status.'
  };
  getSelectedImageInfo = async () => {
    return {
      title: 'mermaid',
      description: `
stateDiagram
[*] --> Still
Still --> [*]

Still --> Moving
Moving --> Still
Moving --> Crash
Crash --> [*]
      `
    }
  }
  deselect = async () => {
    return;
  }
  removeLineBreaks = async (value: string) => {
    return value.replace(/\n/g, ' ');
  }
  runScript = async (script: string) => {
    return;
  }
}
export default new SheetServiceMock();