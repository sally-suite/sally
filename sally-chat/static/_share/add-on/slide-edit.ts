/**
 * 幻灯片精细编辑（ONLYOFFICE Presentation API）
 *
 * slideId 约定为 0-based 索引字符串（"0"、"1"…），与 get_slides_overview 返回一致。
 *
 * callCommand 约束见 sheet-read.ts 文件头。
 */
import {
  CellStyle,
  FriendlyTableOptions,
  FriendlyTableUpdateOptions,
  ShapeInfo,
  ShapeParams,
  ShapeStyle,
  SlideInfo,
  TextStyleParams,
} from 'chat-list/types/api/slide';
import { runCommand, setScope } from './doc-utils';

async function runSlide<T>(action: string, extra: Record<string, unknown> = {}): Promise<T> {
  setScope({ action, ...extra });
  const raw = await runCommand(function slideEditCommand() {
    const s = Asc.scope || {};
    const action = s.action;
    const EMU_PER_INCH = 914400;

    function presentation() {
      return Api.GetPresentation();
    }

    function slideIndexFromId(slideId: string) {
      if (slideId == null || slideId === '') return 0;
      const n = parseInt(String(slideId), 10);
      if (!Number.isNaN(n) && n > 0 && String(n) === String(slideId).trim()) {
        return n - 1;
      }
      return parseInt(String(slideId), 10) || 0;
    }

    function getSlide(slideId: string) {
      return presentation().GetSlideByIndex(slideIndexFromId(slideId));
    }

    function shapeText(shape: any) {
      try {
        const content = shape.GetDocContent();
        if (!content) return '';
        const el = content.GetElement(0);
        if (!el || typeof el.GetText !== 'function') return '';
        return el.GetText() || '';
      } catch (e) {
        return '';
      }
    }

    function shapeInfo(shape: any, index: number) {
      const w = shape.GetWidth();
      const h = shape.GetHeight();
      let left = 0;
      let top = 0;
      if (shape.GetPosition) {
        const pos = shape.GetPosition();
        left = (pos[0] || 0) / EMU_PER_INCH;
        top = (pos[1] || 0) / EMU_PER_INCH;
      }
      return {
        shapeId: String(index),
        type: shape.GetClassType ? String(shape.GetClassType()) : 'shape',
        left,
        top,
        width: (w || 0) / EMU_PER_INCH,
        height: (h || 0) / EMU_PER_INCH,
        text: shapeText(shape),
      };
    }

    function slideSizeInches() {
      const slide = presentation().GetSlideByIndex(0);
      if (!slide) return { width: 10, height: 5.625 };
      return {
        width: (slide.GetWidth() || 9144000) / EMU_PER_INCH,
        height: (slide.GetHeight() || 5143500) / EMU_PER_INCH,
      };
    }

    try {
      if (action === 'get_slides_overview') {
        const pres = presentation();
        const count = pres.GetSlidesCount();
        const size = slideSizeInches();
        const slides = [];
        for (let i = 0; i < count; i++) {
          const slide = pres.GetSlideByIndex(i);
          const texts = [];
          const shapes = slide.GetAllShapes();
          for (let j = 0; j < shapes.length; j++) {
            const t = shapeText(shapes[j]);
            if (t) texts.push(t);
          }
          slides.push({ slideId: String(i), num: i + 1, texts, selected: false });
        }
        return JSON.stringify({
          layout: 'LAYOUT_16x9',
          width: size.width + 'in',
          height: size.height + 'in',
          slides,
        });
      }

      if (action === 'get_slide_detail') {
        const idx = slideIndexFromId(s.slideId);
        const slide = presentation().GetSlideByIndex(idx);
        if (!slide) return JSON.stringify({ slideId: s.slideId, num: idx + 1, shapes: [] });
        const shapes = slide.GetAllShapes();
        const shapeInfos = [];
        for (let j = 0; j < shapes.length; j++) {
          shapeInfos.push(shapeInfo(shapes[j], j));
        }
        const size = slideSizeInches();
        return JSON.stringify({
          slideId: String(idx),
          num: idx + 1,
          shapes: shapeInfos,
          width: size.width + 'in',
          height: size.height + 'in',
        });
      }

      if (action === 'get_selection') {
        const size = slideSizeInches();
        return JSON.stringify({
          slides: [],
          shapes: [],
          width: size.width + 'in',
          height: size.height + 'in',
        });
      }

      if (action === 'add_slide') {
        const pres = presentation();
        const slide = Api.CreateSlide();
        pres.AddSlide(slide);
        const newIndex = pres.GetSlidesCount() - 1;
        if (s.afterSlideId != null && s.afterSlideId !== '') {
          slide.MoveTo(slideIndexFromId(s.afterSlideId) + 1);
        }
        slide.RemoveAllObjects();
        return JSON.stringify({ slideId: String(newIndex), num: newIndex + 1 });
      }

      if (action === 'delete_slide') {
        const slide = getSlide(s.slideId);
        if (slide) slide.Delete();
        return JSON.stringify({ success: true });
      }

      if (action === 'clear_slide') {
        const slide = getSlide(s.slideId);
        if (slide) slide.RemoveAllObjects();
        return JSON.stringify({ success: true });
      }

      if (action === 'reorder_slides') {
        const ids = s.slideIds || [];
        for (let i = 0; i < ids.length; i++) {
          const slide = getSlide(ids[i]);
          if (slide) slide.MoveTo(i);
        }
        return JSON.stringify({ order: ids });
      }

      if (action === 'delete_shape') {
        const slide = getSlide(s.slideId);
        const shapes = slide.GetAllShapes();
        const idx = parseInt(s.shapeId, 10);
        if (shapes[idx]) shapes[idx].Delete();
        return JSON.stringify({ success: true });
      }

      if (action === 'add_shape') {
        const slide = getSlide(s.slideId);
        const p = s.params || {};
        const fill = Api.CreateSolidFill(Api.CreateRGBColor(255, 255, 255));
        const stroke = Api.CreateStroke(0, Api.CreateNoFill());
        const typeMap = {
          textbox: 'rect',
          rectangle: 'rect',
          ellipse: 'ellipse',
          line: 'line',
          image: 'rect',
          roundRectangle: 'roundRect',
        };
        const shapeType = typeMap[p.type] || 'rect';
        const w = (p.width || 1) * EMU_PER_INCH;
        const h = (p.height || 1) * EMU_PER_INCH;
        const shape = Api.CreateShape(shapeType, w, h, fill, stroke);
        shape.SetPosition((p.left || 0) * EMU_PER_INCH, (p.top || 0) * EMU_PER_INCH);
        slide.AddObject(shape);
        if (p.text) {
          const content = shape.GetDocContent();
          const para = content.GetElement(0);
          para.RemoveAllElements();
          para.AddText(p.text);
        }
        const shapes = slide.GetAllShapes();
        const info = shapeInfo(shapes[shapes.length - 1], shapes.length - 1);
        info.text = p.text;
        return JSON.stringify(info);
      }

      if (action === 'set_text') {
        const slide = getSlide(s.slideId);
        const shapes = slide.GetAllShapes();
        const idx = parseInt(s.shapeId, 10);
        const shape = shapes[idx];
        if (shape) {
          const content = shape.GetDocContent();
          const para = content.GetElement(0);
          para.RemoveAllElements();
          para.AddText(s.text || '');
        }
        const info = shapeInfo(shape, idx);
        info.text = s.text;
        return JSON.stringify(info);
      }

      if (action === 'set_shape_geometry') {
        const slide = getSlide(s.slideId);
        const shapes = slide.GetAllShapes();
        const idx = parseInt(s.shapeId, 10);
        const shape = shapes[idx];
        const p = s.params || {};
        if (p.left != null || p.top != null) {
          shape.SetPosition(
            (p.left != null ? p.left : 0) * EMU_PER_INCH,
            (p.top != null ? p.top : 0) * EMU_PER_INCH,
          );
        }
        if (p.width != null && p.height != null) {
          shape.SetSize(p.width * EMU_PER_INCH, p.height * EMU_PER_INCH);
        }
        return JSON.stringify(shapeInfo(shape, idx));
      }

      if (action === 'set_slide_background') {
        const slide = getSlide(s.slideId);
        const p = s.params || {};
        if (p.type === 'color' && p.color) {
          const hex = String(p.color).replace('#', '');
          const r = parseInt(hex.slice(0, 2), 16) || 0;
          const g = parseInt(hex.slice(2, 4), 16) || 0;
          const b = parseInt(hex.slice(4, 6), 16) || 0;
          slide.SetBackground(Api.CreateSolidFill(Api.CreateRGBColor(r, g, b)));
        } else if (p.type === 'none') {
          slide.ClearBackground();
        }
        return JSON.stringify({ slideId: s.slideId });
      }

      if (action === 'find_replace_text') {
        const pres = presentation();
        const find = s.find || '';
        const replace = s.replace || '';
        let replacedCount = 0;
        const slideIds = s.slideIds;
        const count = pres.GetSlidesCount();
        for (let i = 0; i < count; i++) {
          if (slideIds && slideIds.length && slideIds.indexOf(String(i)) === -1) continue;
          const slide = pres.GetSlideByIndex(i);
          const shapes = slide.GetAllShapes();
          for (let j = 0; j < shapes.length; j++) {
            const shape = shapes[j];
            const content = shape.GetDocContent();
            if (!content) continue;
            const elCount = content.GetElementsCount();
            for (let k = 0; k < elCount; k++) {
              const el = content.GetElement(k);
              if (!el || typeof el.GetText !== 'function') continue;
              const raw = el.GetText() || '';
              if (raw.indexOf(find) === -1) continue;
              const cleaned = raw.split(find).join(replace);
              el.RemoveAllElements();
              el.AddText(cleaned);
              replacedCount++;
            }
          }
        }
        return JSON.stringify({ replacedCount });
      }

      if (action === 'insert_image') {
        const slide = getSlide(s.slideId);
        const p = s.params || {};
        const imgSrc = p.base64 || p.url || '';
        if (!imgSrc) return JSON.stringify({ error: 'missing image' });
        const image = Api.CreateImage(imgSrc, (p.width || 2) * EMU_PER_INCH, (p.height || 2) * EMU_PER_INCH);
        image.SetPosition((p.left || 0) * EMU_PER_INCH, (p.top || 0) * EMU_PER_INCH);
        slide.AddObject(image);
        const shapes = slide.GetAllShapes();
        return JSON.stringify(shapeInfo(shapes[shapes.length - 1], shapes.length - 1));
      }

      if (action === 'getSlidesText') {
        const pres = presentation();
        const count = pres.GetSlidesCount();
        const out = [];
        for (let i = 0; i < count; i++) {
          const slide = pres.GetSlideByIndex(i);
          const texts = [];
          const shapes = slide.GetAllShapes();
          for (let j = 0; j < shapes.length; j++) {
            const t = shapeText(shapes[j]);
            if (t) texts.push(t);
          }
          out.push({ id: String(i), texts });
        }
        return JSON.stringify(out);
      }

      return JSON.stringify({ error: 'unknown slide action: ' + action });
    } catch (e: any) {
      return JSON.stringify({ error: e && e.message ? e.message : String(e) });
    }
  });
  if (typeof raw === 'string') {
    const parsed = JSON.parse(raw);
    if (parsed && parsed.error) throw new Error(parsed.error);
    return parsed as T;
  }
  return raw as T;
}

export async function get_slides_overview(): Promise<{
  layout?: string;
  width?: string;
  height?: string;
  slides: SlideInfo[];
}> {
  return runSlide('get_slides_overview');
}

export async function get_slide_detail(slideId: string): Promise<SlideInfo> {
  return runSlide('get_slide_detail', { slideId });
}

export async function get_selection(): Promise<{
  slides: string[];
  shapes: string[];
  width?: string;
  height?: string;
}> {
  return runSlide('get_selection');
}

export async function add_slide(params: {
  afterSlideId?: string;
  layoutName?: string;
  duplicateFromId?: string;
}): Promise<{ slideId: string; num: number }> {
  return runSlide('add_slide', { ...params });
}

export async function delete_slide(slideId: string): Promise<{ success: boolean }> {
  return runSlide('delete_slide', { slideId });
}

export async function clear_slide(slideId: string): Promise<{ success: boolean }> {
  return runSlide('clear_slide', { slideId });
}

export async function reorder_slides(slideIds: string[]): Promise<{ order: string[] }> {
  return runSlide('reorder_slides', { slideIds });
}

export async function add_shape(
  slideId: string,
  params: ShapeParams & { type: 'textbox' | 'rectangle' | 'ellipse' | 'line' | 'image' },
): Promise<ShapeInfo> {
  return runSlide('add_shape', { slideId, params });
}

export async function update_shape(
  slideId: string,
  shapeId: string,
  params: Partial<ShapeParams>,
): Promise<ShapeInfo> {
  if (params.left != null || params.top != null || params.width != null || params.height != null) {
    return runSlide('set_shape_geometry', {
      slideId,
      shapeId,
      params: {
        left: params.left,
        top: params.top,
        width: params.width,
        height: params.height,
      },
    });
  }
  if (params.text != null) {
    return set_text(slideId, shapeId, params.text, undefined);
  }
  return get_slide_detail(slideId).then((d) => d.shapes?.find((s) => s.shapeId === shapeId) || {
    shapeId,
    type: '',
    left: 0,
    top: 0,
    width: 0,
    height: 0,
  });
}

export async function delete_shape(slideId: string, shapeId: string): Promise<{ success: boolean }> {
  return runSlide('delete_shape', { slideId, shapeId });
}

export async function set_text(
  slideId: string,
  shapeId: string,
  text: string,
  _style?: TextStyleParams,
): Promise<ShapeInfo> {
  return runSlide('set_text', { slideId, shapeId, text });
}

export async function set_text_style(
  slideId: string,
  shapeId: string,
  _params: TextStyleParams,
): Promise<ShapeInfo> {
  return get_slide_detail(slideId).then((d) => d.shapes?.find((s) => s.shapeId === shapeId) || {
    shapeId,
    type: '',
    left: 0,
    top: 0,
    width: 0,
    height: 0,
  });
}

export async function find_replace_text(params: {
  find: string;
  replace: string;
  slideIds?: string[];
  matchCase?: boolean;
}): Promise<{ replacedCount: number }> {
  return runSlide('find_replace_text', params);
}

export async function set_shape_style(
  slideId: string,
  shapeId: string,
  _params: ShapeStyle,
): Promise<ShapeInfo> {
  return get_slide_detail(slideId).then((d) => d.shapes?.find((s) => s.shapeId === shapeId) || {
    shapeId,
    type: '',
    left: 0,
    top: 0,
    width: 0,
    height: 0,
  });
}

export async function set_shape_geometry(
  slideId: string,
  shapeId: string,
  params: { left?: number; top?: number; width?: number; height?: number; rotation?: number },
): Promise<ShapeInfo> {
  return runSlide('set_shape_geometry', { slideId, shapeId, params });
}

export async function set_slide_background(
  slideId: string,
  params: { type: 'color' | 'image' | 'none'; color?: string; imageBase64?: string },
): Promise<{ slideId: string }> {
  return runSlide('set_slide_background', { slideId, params });
}

export async function insert_image(
  slideId: string,
  params: {
    base64?: string;
    url?: string;
    left: number;
    top: number;
    width: number;
    height: number;
    altText?: string;
  },
): Promise<ShapeInfo> {
  return runSlide('insert_image', { slideId, params });
}

export async function add_table(_slideId: string, _params: FriendlyTableOptions): Promise<ShapeInfo> {
  throw new Error('ONLYOFFICE 幻灯片表格 API 尚未实现，请使用 add_shape(textbox) 或 insert_image');
}

export async function update_table(
  _slideId: string,
  _shapeId: string,
  _options: FriendlyTableUpdateOptions,
): Promise<ShapeInfo> {
  throw new Error('ONLYOFFICE 幻灯片表格 API 尚未实现');
}

export async function get_table_style(
  _slideId: string,
  _shapeId: string,
): Promise<{ tableBackground?: string; rowCount: number; colCount: number; cells: Record<string, CellStyle> }> {
  return { rowCount: 0, colCount: 0, cells: {} };
}

export async function apply_theme(_params: {
  slideIds?: string[];
  primaryColor?: string;
  fontFamily?: string;
}): Promise<{ affected: number }> {
  return { affected: 0 };
}
