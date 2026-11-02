import { IMessageBody } from 'chat-list/types/chat';
import { IChatWithPromptOptions, ISlideService } from 'chat-list/types/api/slide';
import { getDocumentSession } from 'chat-list/utils/document-session';
import {
  insertText,
  insertTable,
  getSelectedText,
  registSelectEvent,
  runScript,
  insertImage,
  getDocumentContent,
  getSelectedImageInfo,
  createPage,
  createCover,
  createEnd,
  getSlidesText,
  setSpeakerNote,
  generateSlide,
  deselect,
  getSlides,
  getSelectedSlides,
  insertSlidesFromBase64,
  generatePresentation,
  showSidePanel,
} from '../add-on/slide';
import * as slideEdit from '../add-on/slide-edit';

class EnterpriseSlideService implements ISlideService {
  insertTable = insertTable;
  insertImage = insertImage;
  insertText = insertText;
  getSelectedText = getSelectedText;
  getDocumentContent = getDocumentContent;
  getSelectedImageInfo = getSelectedImageInfo;
  // generateSlide = generateSlide;
  // generatePresentation = generatePresentation;
  // createPage = createPage;
  // createCover = createCover;
  // createEnd = createEnd;
  deselect = deselect;
  getSlidesText = getSlidesText;
  getSlides = getSlides;
  setSpeakerNote = setSpeakerNote;
  getSelectedSlides = getSelectedSlides;
  insertSlidesFromBase64 = insertSlidesFromBase64;
  runScript = runScript;
  // showSidePanel = showSidePanel;
  registSelectEvent = registSelectEvent;

  // translateDocByGoogle = async (): Promise<string> => '';
  // translateDocByGpt = async (): Promise<string> => '';
  // chatWithPrompt = async (_messages: IMessageBody[], _options: IChatWithPromptOptions): Promise<string> => '';

  get_slides_overview = slideEdit.get_slides_overview;
  get_slide_detail = slideEdit.get_slide_detail;
  get_selection = slideEdit.get_selection;
  add_slide = slideEdit.add_slide;
  delete_slide = slideEdit.delete_slide;
  reorder_slides = slideEdit.reorder_slides;
  add_shape = slideEdit.add_shape;
  update_shape = slideEdit.update_shape;
  delete_shape = slideEdit.delete_shape;
  set_text = slideEdit.set_text;
  set_text_style = slideEdit.set_text_style;
  find_replace_text = slideEdit.find_replace_text;
  set_shape_style = slideEdit.set_shape_style;
  set_shape_geometry = slideEdit.set_shape_geometry;
  set_slide_background = slideEdit.set_slide_background;
  insert_image = slideEdit.insert_image;
  add_table = slideEdit.add_table;
  update_table = slideEdit.update_table;
  get_table_style = slideEdit.get_table_style;
  apply_theme = slideEdit.apply_theme;
  clear_slide = slideEdit.clear_slide;

  getDocInfo = async (): Promise<{ id: string; name: string } | null> => {
    const session = getDocumentSession();
    if (session) {
      const id = `${session.projectId}:${session.filePath}`;
      return { id, name: session.fileName };
    }
    try {
      const ascInfo = (window as any).Asc?.plugin?.info;
      const name = ascInfo?.documentTitle || ascInfo?.documentName || '';
      const id = ascInfo?.documentId || '';
      if (!id && !name) return null;
      return { id: String(id), name };
    } catch {
      return null;
    }
  };
}

export default new EnterpriseSlideService();
