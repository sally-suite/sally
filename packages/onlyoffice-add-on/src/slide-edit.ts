/**
 * 幻灯片精细编辑（ONLYOFFICE Presentation API）
 *
 * slideId 约定为 0-based 索引字符串（"0"、"1"…），与 get_slides_overview 返回一致。
 *
 * callCommand 约束见 sheet-read.ts 文件头。
 *
 * ⚠️ 沙箱代码零 import 约束（重要，修改本文件前先读这里）：
 * runCommand 的回调（slideEditCommand）会被序列化成字符串，在 ONLYOFFICE 的
 * 插件沙箱（VM/eval）里执行，沙箱解析不到 webpack 模块作用域的绑定。因此回调内的代码：
 *   1. 禁止引用回调外部的模块级变量/import（编译产物里的 babel helper import 同理），
 *      否则运行时抛 "xxx is not defined" 且常被 try/catch 静默吞掉，极难排查。
 *      构建侧已通过 webpack 配置的 preset-env targets: { chrome: '80' } 消除
 *      typeof/async 等 helper import（见 webpack.enter.config.js 文件头）。
 *   2. API 能力探测一律用真值判断：if (obj.method)，不要写 typeof obj.method === 'function'
 *      （babel 会把所有 typeof 编译成 _typeof helper，沙箱里引用不到就 ReferenceError）。
 *   3. 只能使用沙箱内可见的东西：回调参数（Asc.scope）、Api 全局、以及回调内定义的函数/常量。
 *
 * ONLYOFFICE 演示文档 API 备忘（与 Office/Word 版差异，容易踩坑）：
 *   - ApiTableCell 没有 SetFill，背景色用 SetBackgroundColor(ApiColor)（兜底 SetShd）；
 *   - SetCellBorder*(sType, fSize毫米, oApiFill)，fSize 单位是毫米（pt × 25.4/72），
 *     个别版本是 Word 风格 (sType, 1/8磅, nSpace, r, g, b)，applyOoCellBorder 做了双签名自适应；
 *   - MergeCells 后被吸收的格子 row.GetCell(c) 返回 null，逐格遍历必须判空；
 *   - 单元格/shape 文本框至少保留一个段落：写文本优先 SetText 或复用首段 AddText（不会多出空首行；
 *     对 content RemoveAllElements 后再 Push 新段落会产生空首行，视觉上文字下移）；
 *   - Api.CreateTable 新建单元格默认顶端对齐，新建表格默认 valign: 'middle' 以对齐 Office 观感。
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
  // ⚠️ 此回调整体会被序列化进 ONLYOFFICE 沙箱执行，内部代码遵守文件头「沙箱代码零 import 约束」
  const raw = await runCommand(function slideEditCommand() {
    const s = Asc.scope || {};
    const action = s.action;
    const EMU_PER_INCH = 914400;

    function presentation() {
      return Api.GetPresentation();
    }

    /** slideId 与 get_slides_overview 一致：0-based 索引字符串 "0"、"1"… */
    function slideIndexFromId(slideId: string) {
      if (slideId == null || slideId === '') return 0;
      const n = parseInt(String(slideId).trim(), 10);
      return Number.isNaN(n) || n < 0 ? 0 : n;
    }

    function normalizeHexColor(hex: string): number | null {
      let h = String(hex || '').replace('#', '').trim();
      if (!h) return null;
      if (h.length === 3) {
        h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      } else if (h.length < 6) {
        h = h.padStart(6, '0');
      } else if (h.length > 6) {
        h = h.slice(0, 6);
      }
      const parsed = parseInt(h, 16);
      return Number.isNaN(parsed) ? null : parsed;
    }

    function hexToInt(hex: string) {
      const n = normalizeHexColor(hex);
      return n == null ? 0xffffff : n;
    }

    /** ES5 环境不支持对象展开（会编译出 _objectSpread helper，沙箱内未定义），
     *  用这个函数做浅合并/浅拷贝 */
    function copyStyles() {
      const out = {};
      for (let i = 0; i < arguments.length; i++) {
        const src = arguments[i];
        if (!src) continue;
        for (const k in src) {
          if (Object.prototype.hasOwnProperty.call(src, k)) out[k] = src[k];
        }
      }
      return out;
    }

    function parseHexRgb(hex: string) {
      const n = hexToInt(hex);
      return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
    }

    /** ShapeStyle.opacity：1=不透明；ONLYOFFICE SetTransparent：0=不透明，1=全透明 */
    function fillTransparencyFromOpacity(style: any): number | null {
      if (!style || style.opacity == null) return null;
      const o = Number(style.opacity);
      if (Number.isNaN(o)) return null;
      return Math.max(0, Math.min(1, 1 - o));
    }

    function applyFillOpacity(fill: any, style: any) {
      if (!fill || !fill.SetTransparent) return;
      const t = fillTransparencyFromOpacity(style);
      if (t != null) fill.SetTransparent(t);
    }

    function presentationColor(r: number, g: number, b: number) {
      if (Api.RGB) return Api.RGB(r, g, b);
      if (Api.CreateRGBColor) return Api.CreateRGBColor(r, g, b);
      if (Api.CreateColorFromRGB) return Api.CreateColorFromRGB((r << 16) | (g << 8) | b);
      return null;
    }

    function createSolidFillFromHex(hex: string, style: any) {
      const rgb = parseHexRgb(hex || '#FFFFFF');
      const color = presentationColor(rgb.r, rgb.g, rgb.b);
      if (Api.CreateSolidFill && color) {
        const fill = Api.CreateSolidFill(color);
        applyFillOpacity(fill, style);
        return fill;
      }
      if (Api.CreateFill && Api.CreateColorFromRGB) {
        const fill = Api.CreateFill(Api.CreateColorFromRGB(hexToInt(hex || '#FFFFFF')), 0);
        applyFillOpacity(fill, style);
        return fill;
      }
      if (Api.CreateSolidFill && Api.CreateRGBColor) {
        const fill = Api.CreateSolidFill(Api.CreateRGBColor(rgb.r, rgb.g, rgb.b));
        applyFillOpacity(fill, style);
        return fill;
      }
      return Api.CreateNoFill ? Api.CreateNoFill() : Api.CreateFill(Api.CreateColorFromRGB(0xffffff), 0);
    }

    function buildShapeFill(style: any) {
      const st = style || {};
      if (st.fillType === 'none' || st.fillType === 'transparent') {
        if (Api.CreateNoFill) return Api.CreateNoFill();
        if (Api.CreateFill && Api.CreateColorFromRGB) {
          return Api.CreateFill(Api.CreateColorFromRGB(0xffffff), 255);
        }
      }
      return createSolidFillFromHex(st.fillColor || '#FFFFFF', st);
    }

    function buildShapeStroke(style: any) {
      const st = style || {};
      const noBorder =
        st.borderStyle === 'none' ||
        (typeof st.borderWidth === 'number' && st.borderWidth === 0 && !st.borderColor);
      const emptyStroke = Api.CreateStroke(
        0,
        Api.CreateNoFill ? Api.CreateNoFill() : Api.CreateFill(Api.CreateColorFromRGB(0), 255),
      );
      if (noBorder) return emptyStroke;

      const widthPt = typeof st.borderWidth === 'number' ? st.borderWidth : 1;
      const widthEmu = Math.round(widthPt * 12700);
      const borderHex = st.borderColor || '#000000';
      const strokeFill = createSolidFillFromHex(borderHex, st);
      const dash = st.borderStyle === 'dash' ? 'dash' : 'solid';
      if (typeof Api.CreateStroke === 'function' && Api.CreateStroke.length > 2) {
        return Api.CreateStroke(widthEmu, strokeFill, dash);
      }
      return Api.CreateStroke(widthEmu, strokeFill);
    }

    function normalizeParagraphJc(align: string) {
      if (align === 'justify') return 'both';
      return align;
    }

    function setParagraphJc(para: any, align: string) {
      if (!para || !align) return false;
      const jc = normalizeParagraphJc(align);
      /** SetJc 后用 GetJc 回读校验：TextRange 快照段落 SetJc 不抛错但不生效，须防"假成功" */
      const verify = (target: any): boolean => {
        if (target && typeof target.GetJc === 'function') {
          try {
            return String(target.GetJc() || '').toLowerCase() === jc;
          } catch (e) {
            return true; // 无法回读时按成功处理
          }
        }
        return true;
      };
      try {
        if (para.SetJc) {
          para.SetJc(jc);
          return verify(para);
        }
        if (para.GetParaPr) {
          const pr = para.GetParaPr();
          if (pr && pr.SetJc) {
            pr.SetJc(jc);
            return verify(pr);
          }
        }
      } catch (e) {
        return false;
      }
      return false;
    }

    /** 水平对齐：paragraphIndex 暂不支持精确指定（TextRange 快照段落 SetJc 不可靠），
     *  一律对 shape 内所有段落设置对齐，保证生效 */
    function applyAlignToShapeText(shape: any, align: string, paragraphIndex?: number) {
      if (!shape || !align) return;
      let aligned = false;

      const applyToAll = (getPara: (i: number) => any, count: number) => {
        for (let i = 0; i < count; i++) {
          aligned = setParagraphJc(getPara(i), align) || aligned;
        }
      };

      // 1) shape 内容路径：GetContent/GetDocContent 的段落（经验证可靠）
      const content = getShapeTextContent(shape);
      if (content && content.GetElementsCount) {
        const count = content.GetElementsCount();
        if (count > 0) {
          applyToAll((i) => content.GetElement(i), count);
          if (aligned) return;
        }
      }

      // 2) TextRange 段落路径（可能为快照对象，setParagraphJc 已做回读校验）
      const range = getShapeTextRange(shape);
      if (range && range.GetAllParagraphs) {
        const paras = range.GetAllParagraphs();
        if (paras && paras.length > 0) {
          applyToAll((i) => paras[i], paras.length);
          if (aligned) return;
        }
      }

      if (range && range.GetParagraph) {
        setParagraphJc(range.GetParagraph(0), align);
      }
    }

    function applyTextRangeStyle(range: any, style: any, opts?: { defaultTextColor?: string }) {
      if (!range) return;
      const st = style || {};
      const font = st.font || {};

      if (font.color && range.SetColor && Api.HexColor) {
        const hex = font.color.indexOf('#') === 0 ? font.color : '#' + font.color;
        range.SetColor(Api.HexColor(hex));
      } else if (opts?.defaultTextColor && range.SetColor && Api.HexColor) {
        range.SetColor(Api.HexColor(opts.defaultTextColor));
      }
      if (font.size != null && range.SetFontSize) {
        range.SetFontSize(Math.round(Number(font.size) * 2));
      }
      if (font.bold === true && range.SetBold) range.SetBold(true);
      else if (font.bold === false && range.SetBold) range.SetBold(false);
      if (font.italic === true && range.SetItalic) range.SetItalic(true);
      else if (font.italic === false && range.SetItalic) range.SetItalic(false);
      if (font.name && range.SetFontFamily) range.SetFontFamily(font.name);
      if (font.underline === true && range.SetUnderline) range.SetUnderline(true);
      else if (font.underline === false && range.SetUnderline) range.SetUnderline(false);
    }

    function getShapeTextRange(shape: any) {
      if (!shape || !shape.GetTextRange) return null;
      try {
        return shape.GetTextRange();
      } catch (e) {
        return null;
      }
    }

    function getShapeTextContent(shape: any) {
      if (!shape) return null;
      if (shape.GetContent) return shape.GetContent();
      if (shape.GetDocContent) return shape.GetDocContent();
      return null;
    }

    /** 写入 shape 文本：复用首段（与 setCellText 相同，避免 RemoveAllElements + Push 多出空首行） */
    function writeShapeTextContent(shape: any, text: string, style?: any): boolean {
      const str = String(text == null ? '' : text);
      if (shape && shape.SetText) {
        try {
          shape.SetText(str);
          if (style?.align) applyAlignToShapeText(shape, style.align, style.paragraphIndex);
          return true;
        } catch (e) { /* fallthrough */ }
      }
      const content = getShapeTextContent(shape);
      if (!content) return false;
      try {
        const count = content.GetElementsCount ? content.GetElementsCount() : 0;
        const first = count > 0 ? content.GetElement(0) : null;
        if (first && first.AddText) {
          if (first.RemoveAllElements) first.RemoveAllElements();
          first.AddText(str);
          for (let i = 1; i < count; i++) {
            if (!content.RemoveElement) break;
            try { content.RemoveElement(1); } catch (e) { break; }
          }
          return true;
        }
      } catch (e) { /* ignore */ }
      try {
        content.RemoveAllElements();
        const para = Api.CreateParagraph();
        para.AddText(str);
        content.Push(para);
        return true;
      } catch (e) {
        return false;
      }
    }

    function addTextToShapeContent(shape: any, text: string, style?: any) {
      const str = text || '';
      let wrote = writeShapeTextContent(shape, str, undefined);
      if (!wrote) {
        const range = getShapeTextRange(shape);
        if (range && range.SetText) {
          range.SetText(str);
          wrote = true;
        }
      }
      if (!wrote) return;
      const range = getShapeTextRange(shape);
      if (range) {
        applyTextRangeStyle(range, style, { defaultTextColor: '#000000' });
      }
      if (style?.align) applyAlignToShapeText(shape, style.align, style.paragraphIndex);
    }

    /** 直接对已有 shape 设置样式；返回是否真正调用到 SetFill/SetOutLine（部分版本取回的
     *  shape 对象没有这些方法，需走重建兜底） */
    function applyShapeStyleToDrawing(shape: any, style: any): boolean {
      if (!shape || !style) return false;
      const hasSetFill = typeof shape.SetFill === 'function';
      const hasSetOutLine = typeof shape.SetOutLine === 'function';
      const hasSetStroke = typeof shape.SetStroke === 'function';
      if (!hasSetFill && !hasSetOutLine && !hasSetStroke) return false;

      const fill = buildShapeFill(style);
      const stroke = buildShapeStroke(style);
      if (hasSetFill) shape.SetFill(fill);
      if (hasSetOutLine) shape.SetOutLine(stroke);
      else if (hasSetStroke) shape.SetStroke(stroke);

      const t = fillTransparencyFromOpacity(style);
      if (t != null) {
        if (shape.GetFill) {
          const appliedFill = shape.GetFill();
          if (appliedFill && appliedFill.SetTransparent) appliedFill.SetTransparent(t);
        }
        const line = shape.GetLine ? shape.GetLine() : null;
        if (line && line.GetFill) {
          const strokeFill = line.GetFill();
          if (strokeFill && strokeFill.SetTransparent) strokeFill.SetTransparent(t);
        }
      }
      return true;
    }

    /** 参考 add_shape 的实现重建 shape：旧 shape 的 SetFill/SetOutLine 不可用时，
     *  用 Api.CreateShape(type, w, h, fill, stroke) 新建并复制位置/尺寸/文本 */
    function rebuildShapeWithStyle(slide: any, idx: number, style: any) {
      const shapes = slide.GetAllShapes();
      const old = shapes[idx];
      if (!old) return null;
      const type = old.GetClassType ? String(old.GetClassType()) : 'rect';
      const typeMap: Record<string, string> = {
        rect: 'rect',
        shape: 'rect',
        ellipse: 'ellipse',
        line: 'line',
        roundRect: 'roundRect',
      };
      const shapeType = typeMap[type] || 'rect';
      const w = old.GetWidth() || 914400;
      const h = old.GetHeight() || 914400;
      const pos = old.GetPosition ? old.GetPosition() : [0, 0];
      const text = shapeText(old);
      const newShape = Api.CreateShape(shapeType, w, h, buildShapeFill(style), buildShapeStroke(style));
      newShape.SetPosition(pos[0] || 0, pos[1] || 0);
      slide.AddObject(newShape);
      if (text) {
        addTextToShapeContent(newShape, text, style?.align ? { align: style.align } : undefined);
      }
      old.Delete();
      const shapes2 = slide.GetAllShapes();
      let newIdx = shapes2.indexOf(newShape);
      if (newIdx < 0) newIdx = Math.max(0, shapes2.length - 1);
      return { shape: shapes2[newIdx], idx: newIdx };
    }

    function getSlide(slideId: string) {
      return presentation().GetSlideByIndex(slideIndexFromId(slideId));
    }

    /** 收集 slide 上全部绘图对象：shapes + images + charts + tables（按对象去重，
     *  GetAllShapes 优先，保持既有 shapeId 顺序稳定） */
    function collectSlideDrawings(slide: any) {
      const out: any[] = [];
      const seen: any[] = [];
      const push = (o: any) => {
        if (!o || seen.indexOf(o) !== -1) return;
        seen.push(o);
        out.push(o);
      };
      const getters = [
        slide.GetAllShapes,
        slide.GetAllImages,
        slide.GetAllCharts,
        slide.GetAllTables,
      ];
      for (let g = 0; g < getters.length; g++) {
        if (typeof getters[g] !== 'function') continue;
        try {
          const arr = getters[g].call(slide) || [];
          for (let i = 0; i < arr.length; i++) push(arr[i]);
        } catch (e) { /* ignore */ }
      }
      return out;
    }

    /** 按能力判断是否为表格对象（ApiTable 可能没有 GetClassType） */
    function isTableObj(o: any) {
      if (!o) return false;
      if (o.GetClassType && String(o.GetClassType()) === 'table') return true;
      return typeof o.GetRowsCount === 'function' && typeof o.GetRow === 'function';
    }

    function isChartObj(o: any) {
      if (!o) return false;
      if (o.GetClassType && String(o.GetClassType()) === 'chart') return true;
      return typeof o.GetChartType === 'function' || typeof o.GetSeriesCount === 'function';
    }

    function tableText(table: any) {
      try {
        const rows = table.GetRowsCount ? table.GetRowsCount() : 0;
        const cols = table.GetColsCount ? table.GetColsCount() : 0;
        const lines: string[] = [];
        for (let r = 0; r < rows; r++) {
          const row = table.GetRow(r);
          if (!row) continue;
          const cells: string[] = [];
          for (let c = 0; c < cols; c++) {
            const cell = row.GetCell(c);
            if (!cell) {
              cells.push('');
              continue;
            }
            let t = '';
            try {
              if (typeof cell.GetText === 'function') {
                t = cell.GetText() || '';
              }
            } catch (e) { /* ignore */ }
            if (!t) {
              try {
                const content = cell.GetContent ? cell.GetContent() : null;
                if (content) {
                  // 遍历全部段落，而不只是第一段
                  const elCount = content.GetElementsCount ? content.GetElementsCount() : 1;
                  const segs: string[] = [];
                  for (let k = 0; k < elCount; k++) {
                    const el = content.GetElement(k);
                    if (el && typeof el.GetText === 'function') {
                      const s = el.GetText() || '';
                      if (s) segs.push(s);
                    }
                  }
                  if (!segs.length && typeof content.GetText === 'function') {
                    segs.push(content.GetText() || '');
                  }
                  t = segs.join('<br>');
                }
              } catch (e2) { /* ignore */ }
            }
            // Markdown 表格内不能出现裸管道符和换行
            cells.push(String(t).replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>').trim());
          }
          lines.push('| ' + cells.join(' | ') + ' |');
          if (r === 0) {
            // 第二行插入表头分隔线，形成合法 Markdown 表格
            lines.push('| ' + cells.map(() => '---').join(' | ') + ' |');
          }
        }
        return lines.join('\n');
      } catch (e) {
        return '';
      }
    }

    function shapeText(shape: any) {
      try {
        if (isTableObj(shape)) return tableText(shape);
        const range = getShapeTextRange(shape);
        if (range && range.GetText) return range.GetText() || '';
        const content = getShapeTextContent(shape);
        if (!content) return '';
        const el = content.GetElement(0);
        if (!el || typeof el.GetText !== 'function') return '';
        return el.GetText() || '';
      } catch (e) {
        return '';
      }
    }

    /** 表格 2D 数据（对应 Office 版 get_slide_detail 返回的 table 字段，未转义原文） */
    function tableData2D(table: any) {
      const out: string[][] = [];
      try {
        const rows = table.GetRowsCount ? table.GetRowsCount() : 0;
        const cols = table.GetColsCount ? table.GetColsCount() : 0;
        for (let r = 0; r < rows; r++) {
          const row = table.GetRow(r);
          const line: string[] = [];
          for (let c = 0; c < cols; c++) {
            const cell = row ? row.GetCell(c) : null;
            let t = '';
            try {
              if (cell && typeof cell.GetText === 'function') {
                t = cell.GetText() || '';
              } else if (cell) {
                const content = cell.GetContent ? cell.GetContent() : null;
                if (content) {
                  const n = content.GetElementsCount ? content.GetElementsCount() : 1;
                  const segs: string[] = [];
                  for (let k = 0; k < n; k++) {
                    const el = content.GetElement(k);
                    if (el && typeof el.GetText === 'function') segs.push(el.GetText() || '');
                  }
                  t = segs.join(' ');
                }
              }
            } catch (e) { /* ignore */ }
            line.push(String(t).trim());
          }
          out.push(line);
        }
      } catch (e) { /* ignore */ }
      return out;
    }

    /** run 级字体样式（ApiRun：SetBold/SetItalic/SetFontSize/SetFontFamily/SetColor） */
    function applyRunFont(run: any, font: any) {
      if (!run || !font) return;
      try {
        if (font.color && run.SetColor && Api.HexColor) {
          const hex = String(font.color).indexOf('#') === 0 ? font.color : '#' + font.color;
          run.SetColor(Api.HexColor(hex));
        }
        if (font.fontSize != null && run.SetFontSize) {
          run.SetFontSize(Math.round(Number(font.fontSize) * 2));
        }
        if (font.bold != null && run.SetBold) run.SetBold(!!font.bold);
        if (font.italic != null && run.SetItalic) run.SetItalic(!!font.italic);
        if (font.name && run.SetFontFamily) run.SetFontFamily(font.name);
        if (font.underline != null && run.SetUnderline) run.SetUnderline(!!font.underline);
      } catch (e) { /* ignore */ }
    }

    /** 解析 CSS 风格边框缩写，如 "2 solid #FF0000" / "2px dashed red"，
     *  也支持对象 {width(pt), style, color, top/bottom/left/right} 或分号分隔的 per-side 串 */
    function parseBorderStyle(spec: any) {
      if (!spec) return null;
      const map: Record<string, string> = {
        single: 'single', solid: 'single', thin: 'single',
        dashed: 'dashed', dash: 'dashed', dotted: 'dotted', dot: 'dotted',
        double: 'double', thick: 'thick', 'thick-thin': 'thickThin',
        none: 'none', nil: 'none', hidden: 'none',
      };
      const parseOne = (s: string) => {
        const tokens = String(s).trim().split(/\s+/);
        let width = 1;
        let style = 'single';
        let color = '#000000';
        for (let i = 0; i < tokens.length; i++) {
          const t = tokens[i];
          const num = parseFloat(t);
          if (!Number.isNaN(num)) {
            width = num * (/\d+px/.test(t) ? 0.75 : 1); // px→pt
          } else if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(t)) {
            color = t;
          } else if (map[t.toLowerCase()]) {
            style = map[t.toLowerCase()];
          } else if (/^(rgb|hsl)a?\(/i.test(t)) {
            color = t; // 由 normalizeHexColor 处理或忽略
          }
        }
        return { width, style, color };
      };
      // 分号分隔的 per-side："top: 2 solid #F00; bottom: 1 solid #000"
      // 注意：不用 typeof 判型——沙箱环境缺 babel _typeof 辅助函数会抛 ReferenceError
      if (spec.split && spec.indexOf(':') >= 0 && spec.indexOf(';') >= 0) {
        const sides: Record<string, any> = {};
        String(spec).split(';').forEach((seg) => {
          const idx = seg.indexOf(':');
          if (idx > 0) sides[seg.slice(0, idx).trim().toLowerCase()] = parseOne(seg.slice(idx + 1));
        });
        return sides;
      }
      if (spec && !spec.split) {
        const base = parseOne([spec.width != null ? spec.width + 'pt' : '', spec.style || '', spec.color || ''].join(' '));
        const sides: Record<string, any> = {};
        (['top', 'bottom', 'left', 'right'] as const).forEach((k) => {
          sides[k] = spec[k] ? parseOne(String(spec[k])) : base;
        });
        return sides;
      }
      const all = parseOne(String(spec));
      return { top: all, bottom: all, left: all, right: all };
    }

    /** 应用单元格边框：演示文档 ApiTableCell.SetCellBorder*(sType, fSize(mm), oApiFill)。
     *  注意：不用 typeof 做能力探测——本文件会被序列化进 ONLYOFFICE 沙箱执行，
     *  babel 转译 typeof 产生的 _typeof helper（跨模块引入）在沙箱不可达会抛 ReferenceError，
     *  真值判断等价且安全。另外注意：本函数源码会被编辑器做安全扫描，
     *  注释里严禁出现"静态引入"的英文关键字字样，否则整个命令被拒绝执行。 */
    function applyOoCellBorder(cell: any, spec: any) {
      const sides = parseBorderStyle(spec);
      if (!sides || !cell) return;
      const sidesMap: [string, string][] = [
        ['top', 'SetCellBorderTop'],
        ['bottom', 'SetCellBorderBottom'],
        ['left', 'SetCellBorderLeft'],
        ['right', 'SetCellBorderRight'],
      ];
      for (let i = 0; i < sidesMap.length; i++) {
        const [key, method] = sidesMap[i];
        const bd = sides[key];
        if (!bd || !bd.style || bd.style === 'none') continue;
        if (!cell[method]) continue;
        const fill = createSolidFillFromHex(bd.color, {});
        try {
          // 演示文档签名：SetCellBorder*(sType, fSize(毫米), oApiFill)
          cell[method](bd.style, Math.max(0.1, bd.width * 25.4 / 72), fill);
        } catch (e1: any) {
          // Word 风格签名：SetCellBorder*(sType, nSize(1/8磅), nSpace, r, g, b)
          try {
            const rgb = parseHexRgb(bd.color || '#000000');
            cell[method](bd.style, Math.max(1, Math.round(bd.width * 8)), 0, rgb.r, rgb.g, rgb.b);
          } catch (e2: any) { /* ignore */ }
        }
      }
    }

    /** add_table 主体（异常上抛由处理器统一记录） */
    function addTableHandler(s: any) {
      const slide = getSlide(s.slideId);
      const p = s.params || {};
        const data = p.data || [['']];
        const rowCount = data.length;
        const colCount = data[0] ? data[0].length : 1;

        // columns/rows 数量容差（与 Office 版一致）：不足则复制最后一项，超出则截断
        const columns = p.columns && p.columns.length ? p.columns.slice() : null;
        if (columns) {
          while (columns.length < colCount) columns.push(copyStyles(columns[columns.length - 1]));
          columns.length = Math.min(columns.length, colCount);
        }
        const rowsCfg = p.rows && p.rows.length ? p.rows.slice() : null;
        if (rowsCfg) {
          while (rowsCfg.length < rowCount) rowsCfg.push(copyStyles(rowsCfg[rowsCfg.length - 1]));
          rowsCfg.length = Math.min(rowsCfg.length, rowCount);
        }

        const table = Api.CreateTable(rowCount, colCount);
        const layout = p.layout || {};
        // layout 单位为英寸（此前误用点→EMU 系数导致位置/尺寸缩小 72 倍）
        table.SetPosition(
          (layout.left != null ? layout.left : 1) * EMU_PER_INCH,
          (layout.top != null ? layout.top : 1.5) * EMU_PER_INCH,
        );
        if (layout.width != null && layout.height != null) {
          table.SetSize(layout.width * EMU_PER_INCH, layout.height * EMU_PER_INCH);
        }

        // 列宽 / 行高（能力探测，旧编辑器缺 API 时忽略）
        // 列宽优先用 ApiTable.SetColumnWidth（演示文档 API），
        // 兜底 ApiTableCell.SetWidth（部分版本/Word 风格沙箱）
        try {
          if (columns) {
            for (let c = 0; c < colCount; c++) {
              if (!(columns[c] && columns[c].width != null)) continue;
              const wEmu = columns[c].width * EMU_PER_INCH;
              if (table.SetColumnWidth) {
                table.SetColumnWidth(c, wEmu);
              } else {
                const row0 = table.GetRow(0);
                const cell0 = row0 && row0.GetCell(c);
                if (cell0 && cell0.SetWidth) cell0.SetWidth(wEmu);
              }
            }
          }
          if (rowsCfg) {
            for (let r = 0; r < rowCount; r++) {
              const row = table.GetRow(r);
              if (rowsCfg[r] && rowsCfg[r].height != null && row.SetHeight) {
                row.SetHeight(rowsCfg[r].height * EMU_PER_INCH);
              }
            }
          }
        } catch (e) { /* ignore */ }

        // 合并单元格（能力探测）
        try {
          if (p.merges && p.merges.length && table.MergeCells) {
            for (let m = 0; m < p.merges.length; m++) {
              const mg = p.merges[m];
              const cellsArr: any[] = [];
              for (let r = mg.row; r < mg.row + (mg.rowSpan || 1); r++) {
                const row = table.GetRow(r);
                if (!row) continue;
                for (let c = mg.col; c < mg.col + (mg.colSpan || 1); c++) {
                  const cell = row.GetCell(c);
                  if (cell) cellsArr.push(cell);
                }
              }
              if (cellsArr.length > 1) table.MergeCells(cellsArr);
            }
          }
        } catch (e) { /* ignore */ }

        // 文本 + 单元格样式：cellStyle 全局 + cells["r,c"] 局部覆盖 + hasHeader 首行加粗
        const cellStyle = p.cellStyle || {};
        const hasHeader = p.hasHeader !== false;
        for (let r = 0; r < rowCount; r++) {
          const row = table.GetRow(r);
          if (!row) continue;
          for (let c = 0; c < colCount; c++) {
            const cell = row.GetCell(c);
            // 合并后被吸收的格子 GetCell 返回 null，跳过（文本/样式只写进合并区左上角）
            if (!cell) continue;
            setCellText(cell, data[r][c]);
            const override = p.cells && p.cells[r + ',' + c] ? p.cells[r + ',' + c] : {};
            const merged = copyStyles(cellStyle, override);
            // OnlyOffice CreateTable 默认顶端对齐，与 Office 版观感不一致，默认垂直居中
            if (merged.valign == null) merged.valign = 'middle';
            if (hasHeader && r === 0 && merged.bold == null) merged.bold = true;
            if (columns && columns[c] && columns[c].align && !merged.align) {
              merged.align = columns[c].align;
            }
            applyOoCellStyle(cell, merged);
          }
        }

        slide.AddObject(table);

        // shapeId 与 get_slide_detail 的 drawings 索引保持一致（取最后加入的表格）
        const drawings = collectSlideDrawings(slide);
        let tIdx = -1;
        for (let i = drawings.length - 1; i >= 0; i--) {
          if (isTableObj(drawings[i])) { tIdx = i; break; }
        }
        if (tIdx < 0) tIdx = Math.max(0, drawings.length - 1);
        const t = drawings[tIdx];
        let leftIn = layout.left != null ? layout.left : 1;
        let topIn = layout.top != null ? layout.top : 1.5;
        let wIn = layout.width != null ? layout.width : 4;
        let hIn = layout.height != null ? layout.height : 2;
        if (t && t.GetPosition) {
          const pos = t.GetPosition();
          leftIn = (pos[0] || 0) / EMU_PER_INCH;
          topIn = (pos[1] || 0) / EMU_PER_INCH;
        }
        if (t && t.GetWidth && t.GetHeight) {
          wIn = (t.GetWidth() || 0) / EMU_PER_INCH;
          hIn = (t.GetHeight() || 0) / EMU_PER_INCH;
        }
        return JSON.stringify({
          shapeId: String(tIdx),
          type: 'table',
          left: leftIn,
          top: topIn,
          width: wIn,
          height: hIn,
          table: data,
        });
    }

    /** CellStyle（bold/italic/fontSize/color/background/align/valign/border）应用到 ApiTableCell。
     *  各能力独立 try：一段抛错不影响其余（此前整包 try 导致段落异常吞掉边框/背景） */
    function applyOoCellStyle(cell: any, style: any) {
      if (!cell || !style) return;
      // 段落对齐 + 字体
      try {
        const content = cell.GetContent ? cell.GetContent() : null;
        if (content && content.GetElementsCount) {
          const n = content.GetElementsCount();
          for (let i = 0; i < n; i++) {
            const para = content.GetElement(i);
            if (!para) continue;
            if (style.align) setParagraphJc(para, style.align);
            const font = style.font || style;
            const needFont =
              font.bold != null || font.italic != null || font.fontSize != null ||
              font.color || font.name || font.underline != null;
            if (needFont && para.GetElementsCount) {
              const rn = para.GetElementsCount();
              for (let k = 0; k < rn; k++) {
                applyRunFont(para.GetElement(k), font);
              }
            }
          }
        }
      } catch (e) { /* ignore */ }
      // 背景色
      try {
        if (style.background) {
          // 演示文档 ApiTableCell 没有 SetFill，背景色用 SetBackgroundColor（ApiColor）
          if (typeof cell.SetBackgroundColor === 'function') {
            cell.SetBackgroundColor(Api.HexColor(style.background));
          } else if (typeof cell.SetShd === 'function') {
            cell.SetShd('clear', Api.HexColor(style.background));
          }
        }
      } catch (e) { /* ignore */ }
      // 边框
      try {
        if (style.border) {
          applyOoCellBorder(cell, style.border);
        }
      } catch (e) { /* ignore */ }
      // 垂直对齐
      try {
        if (style.valign && cell.SetVerticalAlign) {
          const v = ({ top: 'top', middle: 'center', bottom: 'bottom' } as Record<string, string>)[style.valign];
          if (v) cell.SetVerticalAlign(v);
        }
      } catch (e) { /* ignore */ }
    }

    /** 覆盖单元格文本：复用已有首段（RemoveAllElements 后 Push 新段落会多出空首行，
     *  导致文字下移看起来不垂直居中），多余的段落删除 */
    function setCellText(cell: any, text: string) {
      const content = cell.GetContent();
      const str = String(text == null ? '' : text);
      // 官方 API：整体替换单元格内容，不留空段落（真值判断，沙箱内避免 babel _typeof）
      if (cell.SetText) {
        try { return cell.SetText(str); } catch (e) { /* fallthrough */ }
      }
      try {
        const count = content.GetElementsCount ? content.GetElementsCount() : 0;
        const first = count > 0 ? content.GetElement(0) : null;
        if (first && first.AddText) {
          if (first.RemoveAllElements) first.RemoveAllElements();
          first.AddText(str);
          // 删除首段之外的多余段落
          for (let i = 1; i < count; i++) {
            if (!content.RemoveElement) break;
            try { content.RemoveElement(1); } catch (e) { break; }
          }
          return first;
        }
      } catch (e) { /* ignore */ }
      // 兜底：旧路径（可能出现空首行，仅在复用失败时使用）
      content.RemoveAllElements();
      const para = Api.CreateParagraph();
      para.AddText(str);
      content.Push(para);
      return para;
    }

    /** 按 detail 的 drawings 索引解析表格（与 get_slide_detail 的 shapeId 一致） */
    function getTableByDrawingId(slide: any, shapeId: any) {
      const idx = parseInt(String(shapeId), 10) || 0;
      const drawings = collectSlideDrawings(slide);
      const o = drawings[idx];
      if (o && isTableObj(o)) return { table: o, idx };
      // 兜底：按 GetAllTables 自己的索引（兼容旧调用方传的表索引）
      const tables = slide.GetAllTables ? slide.GetAllTables() : [];
      if (tables[idx]) return { table: tables[idx], idx };
      return null;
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
      const cls = shape.GetClassType
        ? String(shape.GetClassType())
        : isTableObj(shape) ? 'table' : isChartObj(shape) ? 'chart' : 'shape';
      const info: Record<string, unknown> = {
        shapeId: String(index),
        type: cls,
        left,
        top,
        width: (w || 0) / EMU_PER_INCH,
        height: (h || 0) / EMU_PER_INCH,
        text: shapeText(shape),
      };
      if (isTableObj(shape)) {
        info.rowCount = shape.GetRowsCount ? shape.GetRowsCount() : 0;
        info.colCount = shape.GetColsCount ? shape.GetColsCount() : 0;
        info.table = tableData2D(shape);
      }
      if (cls === 'chart') {
        try {
          if (shape.GetChartType) info.chartType = String(shape.GetChartType());
          if (shape.GetTitle) {
            const title = shape.GetTitle();
            if (title && title.GetText) info.chartTitle = title.GetText() || '';
          }
        } catch (e) { /* ignore */ }
      }
      return info;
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
        const curIdx = pres.GetCurSlideIndex ? pres.GetCurSlideIndex() : -1;
        const slides = [];
        for (let i = 0; i < count; i++) {
          const slide = pres.GetSlideByIndex(i);
          const texts = [];
          const shapes = collectSlideDrawings(slide);
          for (let j = 0; j < shapes.length; j++) {
            const t = shapeText(shapes[j]);
            if (t) texts.push(t);
          }
          slides.push({
            slideId: String(i),
            num: i + 1,
            texts,
            selected: curIdx === i,
          });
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
        const drawings = collectSlideDrawings(slide);
        const shapeInfos = [];
        for (let j = 0; j < drawings.length; j++) {
          shapeInfos.push(shapeInfo(drawings[j], j));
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
        const pres = presentation();
        const size = slideSizeInches();
        const slides: string[] = [];
        const shapes: string[] = [];
        const curIdx = pres.GetCurSlideIndex ? pres.GetCurSlideIndex() : -1;
        if (curIdx >= 0) {
          slides.push(String(curIdx));
        }
        return JSON.stringify({
          slides,
          shapes,
          width: size.width + 'in',
          height: size.height + 'in',
        });
      }

      if (action === 'add_slide') {
        const pres = presentation();
        const afterIdx =
          s.afterSlideId != null && s.afterSlideId !== ''
            ? slideIndexFromId(s.afterSlideId) + 1
            : pres.GetSlidesCount();

        let slide: any;
        if (s.duplicateFromId != null && s.duplicateFromId !== '') {
          const source = getSlide(s.duplicateFromId);
          slide = source && source.Duplicate ? source.Duplicate(afterIdx) : null;
          if (!slide) {
            return JSON.stringify({ error: 'duplicateFromId failed' });
          }
        } else {
          slide = Api.CreateSlide();
          pres.AddSlide(slide, afterIdx);
          slide.RemoveAllObjects();
        }

        const newIndex =
          slide && typeof slide.GetSlideIndex === 'function'
            ? slide.GetSlideIndex()
            : Math.max(0, afterIdx);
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
        const style = p.style || {};
        // textbox 默认透明填充 + 无边框（叠加在其他 shape 上不应遮挡背景）；
        // 用户显式传了 fillType/fillColor/border 样式时尊重用户设置
        if (p.type === 'textbox') {
          if (!style.fillType && !style.fillColor) style.fillType = 'none';
          if (!style.borderStyle && !style.borderColor && style.borderWidth == null) style.borderStyle = 'none';
        }
        const fill = buildShapeFill(style);
        const stroke = buildShapeStroke(style);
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
          addTextToShapeContent(shape, p.text, style);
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
          addTextToShapeContent(shape, s.text || '', s.style || undefined);
        }
        const info = shapeInfo(shape, idx);
        info.text = s.text;
        return JSON.stringify(info);
      }

      if (action === 'set_text_style') {
        const slide = getSlide(s.slideId);
        const shapes = slide.GetAllShapes();
        const idx = parseInt(s.shapeId, 10);
        const shape = shapes[idx];
        if (!shape) return JSON.stringify({ error: 'shape not found' });
        const range = getShapeTextRange(shape);
        if (!range) {
          return JSON.stringify({ error: 'GetTextRange unavailable for shape' });
        }
        applyTextRangeStyle(range, s.params || {});
        if (s.params && s.params.align) {
          applyAlignToShapeText(shape, s.params.align, s.params.paragraphIndex);
        }
        const info = shapeInfo(shape, idx);
        return JSON.stringify(info);
      }

      if (action === 'set_shape_style') {
        const slide = getSlide(s.slideId);
        const shapes = slide.GetAllShapes();
        const idx = parseInt(s.shapeId, 10);
        const shape = shapes[idx];
        if (!shape) return JSON.stringify({ error: 'shape not found' });
        const params = s.params || {};
        let styledShape = shape;
        let shapeIdx = idx;
        const applied = applyShapeStyleToDrawing(shape, params);
        if (!applied) {
          // 旧编辑器：取回的 shape 无 SetFill/SetOutLine，参考 add_shape 重建
          // （重建时文本会通过 addTextToShapeContent 带上 font/align）
          const rebuilt = rebuildShapeWithStyle(slide, idx, params);
          if (rebuilt) {
            styledShape = rebuilt.shape;
            shapeIdx = rebuilt.idx;
          } else {
            return JSON.stringify({ error: 'shape style API unavailable and rebuild failed' });
          }
        }
        // 文本样式：font 作用于整个文本范围，align 作用于所有段落
        if (params.font) {
          const range = getShapeTextRange(styledShape);
          if (range) applyTextRangeStyle(range, params);
        }
        if (params.align) {
          applyAlignToShapeText(styledShape, params.align);
        }
        return JSON.stringify(shapeInfo(styledShape, shapeIdx));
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
        } else if (p.type === 'image' && p.imageBase64) {
          const blip = Api.CreateBlipFill(p.imageBase64, 'stretch');
          slide.SetBackground(blip);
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

      if (action === 'add_table') {
        try {
          return addTableHandler(s);
        } catch (err) {
          console.error('[slide-edit] add_table failed:', err && (err as any).message, err);
          return JSON.stringify({ error: 'add_table failed: ' + (err && (err as any).message) });
        }
      }

      if (action === 'update_table') {
        const slide = getSlide(s.slideId);
        const found = getTableByDrawingId(slide, s.shapeId);
        if (!found) return JSON.stringify({ error: 'table not found' });
        const table = found.table;
        const opts = s.options || {};

        // 位置/尺寸
        try {
          let curLeft = 0;
          let curTop = 0;
          if (table.GetPosition) {
            const pos = table.GetPosition();
            curLeft = pos[0] || 0;
            curTop = pos[1] || 0;
          }
          const layout = opts.layout || {};
          if (layout.left != null || layout.top != null) {
            table.SetPosition(
              (layout.left != null ? layout.left : curLeft / EMU_PER_INCH) * EMU_PER_INCH,
              (layout.top != null ? layout.top : curTop / EMU_PER_INCH) * EMU_PER_INCH,
            );
          }
          if (layout.width != null && layout.height != null) {
            table.SetSize(layout.width * EMU_PER_INCH, layout.height * EMU_PER_INCH);
          }
        } catch (e) { /* ignore */ }

        const rowsCount = table.GetRowsCount ? table.GetRowsCount() : 0;
        const colsCount = table.GetColsCount ? table.GetColsCount() : 0;

        // columns 列宽/列对齐（优先 ApiTable.SetColumnWidth，兜底 ApiTableCell.SetWidth）
        if (opts.columns) {
          const columns = opts.columns.slice();
          while (columns.length < colsCount && columns.length > 0) {
            columns.push(columns[columns.length - 1] || {});
          }
          for (let c = 0; c < Math.min(columns.length, colsCount); c++) {
            const colDef = columns[c] || {};
            const wEmu = colDef.width != null ? colDef.width * EMU_PER_INCH : null;
            if (wEmu != null && table.SetColumnWidth) {
              try { table.SetColumnWidth(c, wEmu); } catch (e) { /* ignore */ }
            }
            // align 需逐格设置；旧版无 SetColumnWidth 时列宽走 cell.SetWidth 兜底
            for (let r = 0; r < rowsCount; r++) {
              const row = table.GetRow(r);
              if (!row) continue;
              const cell = row.GetCell(c);
              if (!cell) continue;
              if (wEmu != null && !table.SetColumnWidth && cell.SetWidth) {
                cell.SetWidth(wEmu);
              }
              if (colDef.align) {
                applyOoCellStyle(cell, { align: colDef.align });
              }
            }
          }
        }

        // cellStyle 全局样式
        if (opts.cellStyle) {
          for (let r = 0; r < rowsCount; r++) {
            const row = table.GetRow(r);
            if (!row) continue;
            for (let c = 0; c < colsCount; c++) {
              const cell = row.GetCell(c);
              if (cell) applyOoCellStyle(cell, opts.cellStyle);
            }
          }
        }

        // data 批量写文本（越界裁剪），同时应用全局样式
        if (opts.data) {
          for (let r = 0; r < Math.min(opts.data.length, rowsCount); r++) {
            const row = table.GetRow(r);
            if (!row) continue;
            const rowData = opts.data[r] || [];
            for (let c = 0; c < Math.min(rowData.length, colsCount); c++) {
              const cell = row.GetCell(c);
              if (!cell) continue;
              setCellText(cell, rowData[c]);
              if (opts.cellStyle) applyOoCellStyle(cell, opts.cellStyle);
            }
          }
        }

        // cells 单格：text + 局部样式覆盖
        if (opts.cells) {
          const keys = Object.keys(opts.cells);
          for (let k = 0; k < keys.length; k++) {
            const parts = keys[k].split(',');
            const r = parseInt(parts[0], 10);
            const c = parseInt(parts[1], 10);
            if (Number.isNaN(r) || Number.isNaN(c) || r >= rowsCount || c >= colsCount) continue;
            const row = table.GetRow(r);
            const cell = row ? row.GetCell(c) : null;
            if (!cell) continue;
            const cellDef = opts.cells[keys[k]] || {};
            if (cellDef.text != null) setCellText(cell, cellDef.text);
            applyOoCellStyle(cell, copyStyles(opts.cellStyle, cellDef));
          }
        }

        let leftIn = 0;
        let topIn = 0;
        let wIn = 0;
        let hIn = 0;
        if (table.GetPosition) {
          const pos = table.GetPosition();
          leftIn = (pos[0] || 0) / EMU_PER_INCH;
          topIn = (pos[1] || 0) / EMU_PER_INCH;
        }
        if (table.GetWidth && table.GetHeight) {
          wIn = (table.GetWidth() || 0) / EMU_PER_INCH;
          hIn = (table.GetHeight() || 0) / EMU_PER_INCH;
        }
        // 诊断：列宽能力探测 + 各列实际宽度（英寸），用于排查 columns 不生效
        const tableSetColumnWidthAvailable = table.SetColumnWidth ? true : false;
        const columnWidths: (number | null)[] = [];
        for (let c = 0; c < colsCount; c++) {
          let w: number | null = null;
          if (table.GetColumnWidth) {
            try { w = (table.GetColumnWidth(c) || 0) / EMU_PER_INCH; } catch (e) { /* ignore */ }
          }
          columnWidths.push(w);
        }
        return JSON.stringify({
          shapeId: s.shapeId,
          type: 'table',
          left: leftIn,
          top: topIn,
          width: wIn,
          height: hIn,
          debug: { tableSetColumnWidthAvailable, columnWidths, colsCount, rowsCount },
        });
      }

      if (action === 'get_table_style') {
        const slide = getSlide(s.slideId);
        const found = getTableByDrawingId(slide, s.shapeId);
        if (!found) {
          return JSON.stringify({ rowCount: 0, colCount: 0, cells: {} });
        }
        const table = found.table;
        const rowCount = table.GetRowsCount ? table.GetRowsCount() : 0;
        const colCount = table.GetColsCount ? table.GetColsCount() : 0;
        const cells = {};
        const data2d = tableData2D(table);
        for (let r = 0; r < rowCount; r++) {
          for (let c = 0; c < colCount; c++) {
            cells[r + ',' + c] = { text: data2d[r] ? data2d[r][c] : '' };
          }
        }
        return JSON.stringify({ rowCount, colCount, cells });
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
  if (raw == null) {
    // ONLYOFFICE callCommand 在沙箱内抛错/未 return、或编辑器未就绪时会回调空值，
    // 这里必须抛错而不是把 undefined 透传给调用方（否则上层表现为莫名 NPE）
    throw new Error('slideEditCommand 沙箱返回空值（编辑器未就绪或沙箱内抛错），action=' + action);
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
  let result: ShapeInfo | undefined;

  if (
    params.left != null ||
    params.top != null ||
    params.width != null ||
    params.height != null
  ) {
    result = await runSlide('set_shape_geometry', {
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

  if (params.style) {
    result = await runSlide('set_shape_style', { slideId, shapeId, params: params.style });
  }

  if (params.text != null) {
    const textStyle: TextStyleParams | undefined = params.style
      ? { font: params.style.font, align: params.style.align }
      : undefined;
    result = await set_text(slideId, shapeId, params.text, textStyle);
  }

  if (result) return result;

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
  style?: TextStyleParams,
): Promise<ShapeInfo> {
  return runSlide('set_text', { slideId, shapeId, text, style });
}

export async function set_text_style(
  slideId: string,
  shapeId: string,
  params: TextStyleParams,
): Promise<ShapeInfo> {
  return runSlide('set_text_style', { slideId, shapeId, params });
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
  params: ShapeStyle,
): Promise<ShapeInfo> {
  return runSlide('set_shape_style', { slideId, shapeId, params });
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

export async function add_table(slideId: string, params: FriendlyTableOptions): Promise<ShapeInfo> {
  return runSlide('add_table', { slideId, params });
}

export async function update_table(
  slideId: string,
  shapeId: string,
  options: FriendlyTableUpdateOptions,
): Promise<ShapeInfo> {
  return runSlide('update_table', { slideId, shapeId, options });
}

export async function get_table_style(
  slideId: string,
  shapeId: string,
): Promise<{ tableBackground?: string; rowCount: number; colCount: number; cells: Record<string, CellStyle> }> {
  return runSlide('get_table_style', { slideId, shapeId });
}

export async function apply_theme(_params: {
  slideIds?: string[];
  primaryColor?: string;
  fontFamily?: string;
}): Promise<{ affected: number }> {
  return { affected: 0 };
}
