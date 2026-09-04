import { ISlideService } from 'chat-list/types/api/slide'
import {
  insertText, insertTable, getSelectedText, registSelectEvent, runScript, insertImage,
  getDocumentContent, getSelectedImageInfo, createPage, getSlidesText, setSpeakerNote,
  deselect, getSlides, getSelectedSlides, insertSlidesFromBase64
} from '../add-on/slide'

import * as slideEdit from '../add-on/slide-edit';

class SheetServiceMock implements ISlideService {
  showSidePanel: (name: string, type: string) => Promise<void>;
  insertTable = insertTable;
  insertImage = insertImage;
  insertText = insertText;
  getSelectedText = getSelectedText;
  getDocumentContent = getDocumentContent;
  getSelectedImageInfo = getSelectedImageInfo;
  registSelectEvent?: (callback: (text: string) => void) => Promise<void> = registSelectEvent;
  runScript = runScript;
  deselect = deselect;
  getSlidesText = getSlidesText;
  getSlides = getSlides;
  setSpeakerNote = setSpeakerNote;
  getSelectedSlides = getSelectedSlides;
  insertSlidesFromBase64 = insertSlidesFromBase64;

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

  // WPS：FullName（本地路径或云端地址）作为 id，Name 作为展示名。
  getDocInfo = async (): Promise<{ id: string; name: string } | null> => {
    try {
      const pres = (window as any).Application?.ActivePresentation;
      if (!pres) return null;
      const name = pres.Name || '';
      const id = pres.FullName || name;
      if (!id) return null;
      return { id, name };
    } catch {
      return null;
    }
  };
}
export default new SheetServiceMock();