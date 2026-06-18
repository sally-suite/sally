import { IMessageBody } from 'chat-list/types/chat';
import { FriendlyTableUpdateOptions, IChatWithPromptOptions, ISlideService, ShapeInfo } from 'chat-list/types/api/slide'
import {
  insertText, insertTable, getSelectedText, registSelectEvent, runScript, insertImage,
  getDocumentContent, getSelectedImageInfo, createPage, createCover, createEnd, getSlidesText, setSpeakerNote,
  generateSlide, deselect, getSlides, getSelectedSlides, insertSlidesFromBase64, generatePresentation
} from '../add-on/slide'
import * as slideEdit from '../add-on/slide-edit';

class SheetServiceMock implements ISlideService {
  showSidePanel: (name: string, type: string) => Promise<void>;
  generateSlide = generateSlide;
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
  createPage = createPage;
  runScript = runScript;
  deselect = deselect;
  createCover = createCover;
  createEnd = createEnd;
  getSlidesText = getSlidesText;
  getSlides = getSlides;
  setSpeakerNote = setSpeakerNote;
  getSelectedSlides = getSelectedSlides;
  insertSlidesFromBase64 = insertSlidesFromBase64;
  generatePresentation = generatePresentation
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
  apply_theme = slideEdit.apply_theme;
  clear_slide = slideEdit.clear_slide;
}
export default new SheetServiceMock();