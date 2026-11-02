import type { ISlideService } from 'chat-list/types/api/slide';

export type SlideApiMethodName = keyof Pick<
  ISlideService,
  | 'insertTable'
  | 'insertText'
  | 'insertImage'
  | 'getSelectedText'
  | 'getDocumentContent'
  | 'getSelectedImageInfo'
  | 'deselect'
  | 'getSlidesText'
  | 'getSlides'
  | 'setSpeakerNote'
  | 'getSelectedSlides'
  | 'insertSlidesFromBase64'
  | 'runScript'
  | 'getDocInfo'
  | 'get_slides_overview'
  | 'get_slide_detail'
  | 'get_selection'
  | 'add_slide'
  | 'delete_slide'
  | 'reorder_slides'
  | 'add_shape'
  | 'update_shape'
  | 'delete_shape'
  | 'set_text'
  | 'set_text_style'
  | 'find_replace_text'
  | 'set_shape_style'
  | 'set_shape_geometry'
  | 'set_slide_background'
  | 'insert_image'
  | 'add_table'
  | 'update_table'
  | 'get_table_style'
  | 'apply_theme'
  | 'clear_slide'
>;

type Invoker = (api: ISlideService, params: Record<string, unknown>) => Promise<unknown> | unknown;

const INVOKERS: Record<string, Invoker> = {
  insertTable: (api, p) => api.insertTable(p.value as string[][], p.options as any),
  insertText: (api, p) => api.insertText(p.value as string, p.options as any),
  insertImage: (api, p) =>
    api.insertImage(
      p.base64 as string,
      p.width as number | undefined,
      p.height as number | undefined,
      p.altTitle as string | undefined,
      p.altDescription as string | undefined
    ),
  getSelectedText: (api) => api.getSelectedText(),
  getDocumentContent: (api) => api.getDocumentContent(),
  getSelectedImageInfo: (api) => api.getSelectedImageInfo(),
  deselect: (api) => {
    api.deselect();
    return { ok: true };
  },
  getSlidesText: (api, p) => api.getSlidesText(p.id as string | undefined),
  getSlides: (api, p) => api.getSlides(Boolean(p.isSelected)),
  setSpeakerNote: (api, p) => api.setSpeakerNote(p.id as string, p.content as string),
  getSelectedSlides: (api) => api.getSelectedSlides(),
  insertSlidesFromBase64: (api, p) => api.insertSlidesFromBase64!(p.base64 as string),
  runScript: (api, p) => api.runScript(p.script as string),
  getDocInfo: (api) => api.getDocInfo!(),
  get_slides_overview: (api) => api.get_slides_overview(),
  get_slide_detail: (api, p) => api.get_slide_detail(p.slideId as string),
  get_selection: (api) => api.get_selection(),
  add_slide: (api, p) => api.add_slide(p as any),
  delete_slide: (api, p) => api.delete_slide(p.slideId as string),
  reorder_slides: (api, p) => api.reorder_slides(p.slideIds as string[]),
  add_shape: (api, p) => api.add_shape(p.slideId as string, p.params as any),
  update_shape: (api, p) => api.update_shape(p.slideId as string, p.shapeId as string, p.params as any),
  delete_shape: (api, p) => api.delete_shape(p.slideId as string, p.shapeId as string),
  set_text: (api, p) =>
    api.set_text(p.slideId as string, p.shapeId as string, p.text as string, p.style as any),
  set_text_style: (api, p) => api.set_text_style(p.slideId as string, p.shapeId as string, p.params as any),
  find_replace_text: (api, p) => api.find_replace_text(p as any),
  set_shape_style: (api, p) => api.set_shape_style(p.slideId as string, p.shapeId as string, p.params as any),
  set_shape_geometry: (api, p) => api.set_shape_geometry(p.slideId as string, p.shapeId as string, p.params as any),
  set_slide_background: (api, p) => api.set_slide_background(p.slideId as string, p.params as any),
  insert_image: (api, p) => api.insert_image(p.slideId as string, p.params as any),
  add_table: (api, p) => api.add_table(p.slideId as string, p.params as any),
  update_table: (api, p) => api.update_table(p.slideId as string, p.shapeId as string, p.options as any),
  get_table_style: (api, p) => api.get_table_style(p.slideId as string, p.shapeId as string),
  apply_theme: (api, p) => api.apply_theme(p as any),
  clear_slide: (api, p) => api.clear_slide(p.slideId as string),
};

/** 1×1 red PNG */
export const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

export const SLIDE_API_METHOD_DEFAULTS: { name: SlideApiMethodName; args: Record<string, unknown> }[] = [
  { name: 'getDocInfo', args: {} },
  { name: 'get_slides_overview', args: {} },
  { name: 'get_slide_detail', args: { slideId: '' } },
  { name: 'get_selection', args: {} },
  { name: 'getSelectedText', args: {} },
  { name: 'getDocumentContent', args: {} },
  { name: 'getSelectedImageInfo', args: {} },
  { name: 'getSlides', args: { isSelected: false } },
  { name: 'getSlidesText', args: {} },
  { name: 'getSelectedSlides', args: {} },
  { name: 'add_slide', args: { layoutName: 'Title Slide' } },
  { name: 'delete_slide', args: { slideId: '' } },
  { name: 'reorder_slides', args: { slideIds: [] } },
  { name: 'clear_slide', args: { slideId: '' } },
  {
    name: 'add_shape',
    args: {
      slideId: '',
      params: {
        type: 'rectangle',
        left: 1,
        top: 1,
        width: 2,
        height: 1,
        text: 'New Shape',
        style: {
          fillColor: '#0078D4',
          fillType: 'solid',
          borderColor: '#000000',
          borderWidth: 1,
          borderStyle: 'solid',
          opacity: 0.5,
          align: 'center',
          font: {
            name: 'Arial',
            color: '#FFFFFF',
            size: 18,
            bold: true,
            italic: false,
            underline: false,
          },
        },
      },
    },
  },
  {
    name: 'update_shape',
    args: {
      slideId: '',
      shapeId: '0',
      params: {
        left: 2,
        top: 2,
        width: 3,
        height: 1.5,
        text: 'Updated',
        style: {
          fillColor: '#107C10',
          fillType: 'solid',
          borderColor: '#000000',
          borderWidth: 2,
          borderStyle: 'solid',
          opacity: 0.85,
          align: 'center',
          font: {
            name: 'Arial',
            color: '#FFFFFF',
            size: 20,
            bold: true,
            italic: false,
            underline: false,
          },
        },
      },
    },
  },
  { name: 'delete_shape', args: { slideId: '', shapeId: '' } },
  { name: 'set_text', args: { slideId: '', shapeId: '', text: 'Updated Text' } },
  {
    name: 'set_text_style',
    args: {
      slideId: '',
      shapeId: '0',
      params: {
        paragraphIndex: 0,
        font: {
          name: 'Arial',
          size: 24,
          bold: true,
          italic: true,
          underline: true,
          color: '#FF0000',
        },
        align: 'center',
      },
    },
  },
  { name: 'find_replace_text', args: { find: 'text', replace: 'content' } },
  {
    name: 'set_shape_style',
    args: {
      slideId: '',
      shapeId: '',
      params: {
        fillType: 'solid',
        fillColor: '#0078D4',
        borderColor: '#000000',
        borderWidth: 2,
        borderStyle: 'solid',
        shadow: false,
        opacity: 0.9,
        align: 'center',
        font: {
          name: 'Arial',
          color: '#FFFFFF',
          size: 18,
          bold: true,
          italic: false,
          underline: false,
        },
      },
    },
  },
  {
    name: 'set_shape_geometry',
    args: { slideId: '', shapeId: '', params: { left: 4, top: 4, width: 3, height: 2 } },
  },
  { name: 'set_slide_background', args: { slideId: '', params: { type: 'color', color: '#E5E5E5' } } },
  {
    name: 'insert_image',
    args: {
      slideId: '',
      params: { url: 'https://picsum.photos/400/300', left: 1, top: 1, width: 4, height: 3 },
    },
  },
  {
    name: 'add_table',
    args: {
      slideId: '',
      params: {
        data: [
          ['列A', '列B'],
          ['1', '2'],
        ],
      },
    },
  },
  { name: 'update_table', args: { slideId: '', shapeId: '', options: { cells: { '0,0': { text: '新标题' } } } } },
  { name: 'get_table_style', args: { slideId: '', shapeId: '' } },
  { name: 'apply_theme', args: { slideIds: [], primaryColor: '#1A1A2E', fontFamily: 'Arial' } },
  { name: 'insertText', args: { value: 'Hello from Slide API Tester', options: { type: 'text' } } },
  {
    name: 'insertTable',
    args: {
      value: [
        ['A', 'B'],
        ['1', '2'],
      ],
      options: { fontFace: 'Arial' },
    },
  },
  { name: 'insertImage', args: { base64: TINY_PNG_BASE64, width: 100, height: 100 } },
  { name: 'setSpeakerNote', args: { id: '', content: 'Speaker note from tester' } },
  { name: 'insertSlidesFromBase64', args: { base64: '' } },
  {
    name: 'runScript',
    args: {
      script: `var pres = Api.GetPresentation();\nvar slide = pres.GetSlideByIndex(0);\nif (slide) {\n  var shape = Api.CreateShape("rect", 914400 * 2, 914400, Api.CreateSolidFill(Api.CreateRGBColor(0, 120, 212)), Api.CreateStroke(0, Api.CreateNoFill()));\n  shape.SetPosition(914400, 914400);\n  slide.AddObject(shape);\n}`,
    },
  },
  { name: 'deselect', args: {} },
];

export async function invokeSlideApiMethod(
  api: ISlideService,
  methodName: string,
  params: Record<string, unknown> = {}
): Promise<unknown> {
  const invoker = INVOKERS[methodName];
  if (!invoker) {
    throw new Error(`Method ${methodName} is not registered in slide API tester`);
  }
  const fn = (api as Record<string, unknown>)[methodName];
  if (typeof fn !== 'function') {
    throw new Error(`Method ${methodName} is not available on slideApi (host may not implement it)`);
  }
  return await invoker(api, params);
}

/** 可在浏览器控制台或插件内批量跑用例：import slideApi from '@api/slide' */
export async function runSlideApiBatch(
  api: ISlideService,
  cases: { method: string; args?: Record<string, unknown> }[],
  log: (msg: string) => void = console.log
): Promise<{ method: string; ok: boolean; result?: unknown; error?: string }[]> {
  const results: { method: string; ok: boolean; result?: unknown; error?: string }[] = [];
  for (const c of cases) {
    try {
      log(`→ ${c.method}`);
      const result = await invokeSlideApiMethod(api, c.method, c.args ?? {});
      results.push({ method: c.method, ok: true, result });
      log(`✓ ${c.method}`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      results.push({ method: c.method, ok: false, error: message });
      log(`✗ ${c.method}: ${message}`);
    }
  }
  return results;
}

/** 只读 smoke：适合打开 PPT 后快速验证 host 是否正常 */
export const SLIDE_API_SMOKE_CASES: { method: string; args?: Record<string, unknown> }[] = [
  { method: 'getDocInfo' },
  { method: 'get_slides_overview' },
  { method: 'get_selection' },
  { method: 'getSlides', args: { isSelected: false } },
  { method: 'getSelectedSlides' },
];
