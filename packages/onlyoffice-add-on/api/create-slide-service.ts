import { ISlideService } from 'chat-list/types/api/slide';
import {
  insertText,
  insertTable,
  getSelectedText,
  registSelectEvent,
  runScript,
  insertImage,
  getDocumentContent,
  getSelectedImageInfo,
  deselect,
  getSlidesText,
  setSpeakerNote,
  getSlides,
  getSelectedSlides,
  insertSlidesFromBase64,
} from '../src/slide';
import * as slideEdit from '../src/slide-edit';

export type CreateOnlyOfficeSlideServiceOptions = {
  getDocInfo: () => Promise<{ id: string; name: string } | null>;
};

export function createOnlyOfficeSlideService(options: CreateOnlyOfficeSlideServiceOptions): ISlideService {
  const { getDocInfo } = options;
  class OnlyOfficeSlideService implements ISlideService {
    insertTable = insertTable;
    insertImage = insertImage;
    insertText = insertText;
    getSelectedText = getSelectedText;
    getDocumentContent = getDocumentContent;
    getSelectedImageInfo = getSelectedImageInfo;
    deselect = deselect;
    getSlidesText = getSlidesText;
    getSlides = getSlides;
    setSpeakerNote = setSpeakerNote;
    getSelectedSlides = getSelectedSlides;
    insertSlidesFromBase64 = insertSlidesFromBase64;
    runScript = runScript;
    registSelectEvent = registSelectEvent;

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

    getDocInfo = getDocInfo;
  }
  return new OnlyOfficeSlideService();
}
