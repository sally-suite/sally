/**
 * 幻灯片 API 门面（ONLYOFFICE）
 *
 * callMethod：在插件侧调用编辑器原生方法名，参数为纯 JSON；不执行本 bundle 内的业务模块。
 * callCommand：命令函数内仅用 Api + Asc.scope（见 slide-edit / sheet-read 说明）。
 */
import { Presentation, Slide } from 'chat-list/types/api/slide';
import { ITableOption } from 'chat-list/types/api/sheet';
import { callMethod, runCommand, setScope } from './doc-utils';

export interface InsertSlidesOptions {
  /** 0-based 插入位置，默认插到末尾 */
  index?: number;
  slideStart?: number;
  /** -1 表示到最后一张 */
  slideEnd?: number;
  keepSourceFormatting?: boolean;
}

const base64ToUint8Array = (base64: string): Uint8Array => {
  const pure = base64.includes(',') ? base64.split(',')[1] : base64;
  const bin = atob(pure);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
};

/**
 * file 对象结构以 ONLYOFFICE InsertFromFile 为准；若无效可调整此处。
 */
const buildPptxFileObject = (base64: string) => ({
  fileType: 'pptx',
  data: Array.from(base64ToUint8Array(base64)),
});
import { runScript, showSidePanel, registSelectEvent as registDocSelectEvent } from './doc-edit';
import * as slideEdit from './slide-edit';

export const insertText = async (
  value: string,
  _options?: { type: 'svg' | 'html' | 'text' },
): Promise<void> => {
  await callMethod('PasteText', [value]);
};

export const insertTable = async (value: string[][], _options: ITableOption): Promise<void> => {
  const sel = await slideEdit.get_selection();
  const slideId = sel.slides[0] ?? '0';
  await slideEdit.add_table(slideId, {
    data: value,
    hasHeader: true,
  });
};

export const insertImage = async (base64: string, width?: number, height?: number): Promise<void> => {
  await slideEdit.insert_image('0', {
    base64,
    left: 1,
    top: 1,
    width: width ? width / 72 : 2,
    height: height ? height / 72 : 2,
  });
};

export const getSelectedText = async (): Promise<string> => {
  try {
    return (await callMethod<string>('GetSelectedText', [])) || '';
  } catch {
    return '';
  }
};

export const getDocumentContent = async (): Promise<string> => {
  const overview = await slideEdit.get_slides_overview();
  return JSON.stringify(overview.slides || []);
};

export const registSelectEvent = (callback: (text: string) => void): (() => void) => {
  return registDocSelectEvent(callback);
};

export { showSidePanel, runScript };

export const getSelectedImageInfo = async (): Promise<{ title: string; description: string; src: string }> => {
  try {
    const img = await callMethod<any>('GetImageDataFromSelection', []);
    return { title: '', description: '', src: (img && img.src) || '' };
  } catch {
    return { title: '', description: '', src: '' };
  }
};

export const generateSlide = async (_items: Slide[]): Promise<void> => {};

export const generatePresentation = async (_presentation: Presentation): Promise<void> => {};

export const createPage = async (
  title: string,
  text: string,
  _list?: string[],
  _image?: { src: string; width?: number; height?: number },
  notes?: string,
): Promise<void> => {
  const { slideId } = await slideEdit.add_slide({});
  await slideEdit.add_shape(slideId, {
    type: 'textbox',
    left: 0.5,
    top: 0.5,
    width: 9,
    height: 1,
    text: title,
  });
  if (text) {
    await slideEdit.add_shape(slideId, {
      type: 'textbox',
      left: 0.5,
      top: 1.5,
      width: 9,
      height: 4,
      text,
    });
  }
  if (notes) {
    await setSpeakerNote(slideId, notes);
  }
};

export const createCover = async (title: string, subTitle: string): Promise<void> => {
  const { slideId } = await slideEdit.add_slide({});
  await slideEdit.add_shape(slideId, {
    type: 'textbox',
    left: 1,
    top: 2,
    width: 8,
    height: 1.5,
    text: title,
  });
  await slideEdit.add_shape(slideId, {
    type: 'textbox',
    left: 1,
    top: 3.5,
    width: 8,
    height: 1,
    text: subTitle,
  });
};

export const createEnd = async (title: string, content: string): Promise<void> => {
  await createPage(title, content);
};

export const deselect = (): void => {};

export const getSlidesText = async (id?: string): Promise<{ id: string; texts: string[] }[]> => {
  setScope({ id });
  const raw = await runCommand(function readSlidesText() {
    const pres = Api.GetPresentation();
    const count = pres.GetSlidesCount();
    const filterId = Asc.scope.id;
    const out = [];
    for (let i = 0; i < count; i++) {
      if (filterId && String(i) !== String(filterId)) continue;
      const slide = pres.GetSlideByIndex(i);
      const texts = [];
      const shapes = slide.GetAllShapes();
      for (let j = 0; j < shapes.length; j++) {
        try {
          const content = shapes[j].GetDocContent();
          const el = content && content.GetElement(0);
          const t = el && el.GetText ? el.GetText() : '';
          if (t) texts.push(t);
        } catch (e) { /* ignore */ }
      }
      out.push({ id: String(i), texts });
    }
    return JSON.stringify(out);
  });
  if (typeof raw === 'string') {
    return JSON.parse(raw);
  }
  return [];
};

export const getSlides = async (_isSelected: boolean): Promise<{ id: string }[]> => {
  const overview = await slideEdit.get_slides_overview();
  return (overview.slides || []).map((s) => ({ id: s.slideId }));
};

export const setSpeakerNote = async (id: string, content: string): Promise<void> => {
  setScope({ id, content });
  await runCommand(function setSlideNotes() {
    const s = Asc.scope;
    const idx = parseInt(s.id, 10) || 0;
    const slide = Api.GetPresentation().GetSlideByIndex(idx);
    if (slide && typeof slide.AddNotesText === 'function') {
      slide.AddNotesText(s.content || '');
    }
    return true;
  });
};

export const getSelectedSlides = async (): Promise<{ id: string; num: number; texts: string[] }[]> => {
  const overview = await slideEdit.get_slides_overview();
  return (overview.slides || [])
    .filter((s) => s.selected)
    .map((s) => ({ id: s.slideId, num: s.num, texts: s.texts || [] }));
};

export const insertSlidesFromBase64 = async (
  base64: string,
  options: InsertSlidesOptions = {},
): Promise<void> => {
  setScope({
    insertArgs: {
      file: buildPptxFileObject(base64),
      index: options.index,
      slideStart: options.slideStart ?? 0,
      slideEnd: options.slideEnd ?? -1,
      keepSourceFormatting: options.keepSourceFormatting ?? false,
    },
  });
  await runCommand(function insertSlidesFromFile() {
    const a = Asc.scope.insertArgs;
    const presentation = Api.GetPresentation();
    const index = a.index === undefined ? presentation.GetSlidesCount() : a.index;
    return presentation.InsertFromFile(
      a.file,
      index,
      a.slideStart,
      a.slideEnd,
      a.keepSourceFormatting,
    );
  });
};

export {
  get_slides_overview,
  get_slide_detail,
  get_selection,
  add_slide,
  delete_slide,
  reorder_slides,
  add_shape,
  update_shape,
  delete_shape,
  set_text,
  set_text_style,
  find_replace_text,
  set_shape_style,
  set_shape_geometry,
  set_slide_background,
  insert_image,
  add_table,
  update_table,
  get_table_style,
  apply_theme,
  clear_slide,
} from './slide-edit';
