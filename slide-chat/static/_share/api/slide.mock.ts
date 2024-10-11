import { IChatBody, IChatResult, ICompletionsBody } from 'chat-list/types/chat';
import { ISlideItem, ISlideService } from 'chat-list/types/api/slide';
import { isProd } from 'chat-list/utils';
import api from '.';

class SheetServiceMock implements ISlideService {
  getSelectedText = async () => {
    return ''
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
  };
  generateSlide = async (list: ISlideItem[]) => {
    return;
  }
  createPage = async (title: string, text: string, list: string[]) => {
    return;
  }
  createCover = async (title: string, subTitle: string,) => {
    return;
  };
  createEnd = async (title: string, content: string,) => {
    return;
  };

  getSlidesText = async (title: string, content: string,) => {
    return [{ id: '', texts: ['西安的美食', '羊肉泡馍', '肉夹馍', '凉皮'] }]
  };
  getSlides = async (title: string, content: string,) => {
    return [
      0, 1, 2, 3
    ]
  };
  setSpeakerNote = async (title: string, content: string,) => {
    return;
  };
  getSelectedSlides = async (title: string, content: string,) => {
    return [];
  };
  showSidePanel = async (title: string, content: string,) => {
    return;
  }
  generatePresentation = async (presentation: Presentation) => {
    return;
  }

}
export default new SheetServiceMock();