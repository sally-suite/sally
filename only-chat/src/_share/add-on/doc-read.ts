/**
 * 文档读取类操作（ONLYOFFICE）
 *
 * 负责从文档中读取选中文本、图片信息、文档内容，以及 OOXML/文档内容的更新。
 * 注：ONLYOFFICE 插件 API 没有直接的 OOXML 读写方法，
 * getOoxml / updateOoxml 采用 HTML/纯文本降级实现。
 */
import { callMethod, runCommand, setScope } from './doc-utils';
import image from 'chat-list/utils/image';
import { convertBlocksToAnchoredText, AnchorBlock } from './paragraph-anchors';
import { buildDocumentBlocks } from './paragraph-walk';

/** 选中文本缓存，供 deselect 清除使用 */
let selectedTextCache = '';

/**
 * 获取当前选中的文本。
 */
export const getSelectedText = async (): Promise<string> => {
  const text = await callMethod<string>('GetSelectedText', []);
  console.log('[doc-read] getSelectedText 结果:', text);
  selectedTextCache = text || '';
  return selectedTextCache;
};

/**
 * 取消当前选中，清空缓存。
 */
export const deselect = (): void => {
  selectedTextCache = '';
};

/**
 * 获取选中图片信息（title / description / src）。
 * 使用 GetImageDataFromSelection 取第一张选中图片的数据。
 */
export const getSelectedImageInfo = async (): Promise<{ title: string; description: string; src: string }> => {
  try {
    const img = await callMethod<any>('GetImageDataFromSelection', []);
    console.log('[doc-read] getSelectedImageInfo 结果:', img);
    return {
      title: '',
      description: '',
      src: (img && img.src) || '',
    };
  } catch (e) {
    return { title: '', description: '', src: '' };
  }
};

/**
 * 提取选区中的图片到虚拟文件系统。
 *
 * ONLYOFFICE 插件 API 无法在 callCommand 里读取图片二进制，只能通过
 * GetImageDataFromSelection 获取当前选中图片的数据，因此这里只支持
 * scope='selection'（用户在文档中点击/选中图片后提取）。
 * scope='anchor' / 'all' 不支持，返回空数组。
 *
 * 返回结构 { name, path } 与 Word 版 extractImages 保持一致。
 */
export const extractImages = async (options?: {
  anchor?: string;
  scope?: 'selection' | 'anchor' | 'all';
}): Promise<{ name: string; path: string }[]> => {
  const scope = options?.scope ?? (options?.anchor ? 'anchor' : 'selection');
  if (scope !== 'selection') {
    console.warn('[doc-read] extractImages: ONLYOFFICE only supports scope="selection"');
    return [];
  }
  try {
    const img = await callMethod<any>('GetImageDataFromSelection', []);
    let src: string = (img && img.src) || '';
    if (!src) return [];
    if (!src.startsWith('data:')) {
      // 部分版本返回裸 base64，补上 data URI 前缀
      src = `data:image/png;base64,${src}`;
    }
    const path = await image.set(src);
    return [{ name: 'image1', path }];
  } catch (e) {
    console.error('[doc-read] extractImages failed:', e);
    return [];
  }
};


/**
 * 通过 callCommand 在编辑器上下文收集锚点数据。
 *
 * 统一约定：
 *   - §N 只对【顶层段落】计数（表格内段落不占用编号，与执行端 GetElementsCount()/GetElement()
 *     的顶层段落索引一一对应）；
 *   - 按文档顺序产出 blocks（顶层段落 / 表格，表格为单块）；
 *   - styles / numbering 仅作为样式/列表解析的查表，不参与 §N 计数。
 *   - includeImages 为 true 时，把 blipFill.rasterImageId 里的 base64 图片摘出
 *     （rasterImageId 原地替换为 __ONLY_IMG_TOKEN_n__ 短 token，避免大段 base64
 *     留在文档 JSON 里），随 payload 一并带回插件侧，由插件侧写入项目文件夹。
 *
 * 返回值为可序列化的普通对象，交由纯函数 convertBlocksToAnchoredText 渲染。
 */
function getAnchoredData(includeImages = false): Promise<{
  styles: any;
  numbering: any;
  blocks: AnchorBlock[];
  imagePathMap: Map<string, string>;
}> {
  return new Promise((resolve, reject) => {
    try {
      // callCommand 的函数体在编辑器隔离环境运行，无法引用外部模块变量，
      // 参数统一通过 Asc.scope 传入。
      setScope({ includeImages });
      (window as any).Asc.plugin.callCommand(
        () => {
          const doc = Api.GetDocument();
          // §N 只统计正文【顶层段落】（GetElementsCount()/GetElement() 直接返回的段落）；表格内段落
          // 不参与，故遇表格直接跳过。避开 GetAllParagraphs 会把页眉/页脚段落排到最前的
          // 问题（与 ooxml-executor 一致）。
          const all = (function collectDocParagraphs(d: any): any[] {
            const out: any[] = [];
            try {
              const n = d.GetElementsCount();
              for (let ei = 0; ei < n; ei++) {
                const el = d.GetElement(ei);
                if (!el) continue;
                let kind = '';
                try { kind = String((el.GetClassType && el.GetClassType()) || '').toLowerCase(); } catch (e) { kind = ''; }
                if (!kind) {
                  if (el.GetRowsCount && el.GetColumnsCount && el.GetCell) kind = 'table';
                  else if (el.AddText && el.GetText) kind = 'paragraph';
                }
                if (kind === 'paragraph') out.push(el);
              }
            } catch (e) {
              try { return d.GetAllParagraphs() || []; } catch (e2) { return []; }
            }
            return out;
          })(doc);
          const tables = doc.GetAllTables() || [];
          console.log(doc.ToJSON());

          // 直接用 doc.ToJSON() 的文档模型构建：
          //   - 顶层 content 是“文档顺序”，段落与表格交错排列（见 dm.json 样例）；
          //   - 表格结构为 {type:'table', content:[{type:'tblRow', content:[{type:'tblCell', content:{content:[段落JSON]}}]}]}，
          //     与 renderTable/extractCellText 期望的结构一致，可直接使用。
          // 不再依赖 GetAllParagraphs()/GetAllTables() 的对象引用匹配——那套方案
          // 无法可靠识别表格内段落（日志里 tables=2 但 table blocks=0），导致表格丢失。
          let styles: any = {};
          let numbering: any = {};
          let content: any[] = [];
          try {
            const json = doc.ToJSON(true, true, true, true, true, true);
            let parsed: any;
            try { parsed = JSON.parse(json); } catch (e) { parsed = json; }
            styles = (parsed && parsed.styles) || {};
            numbering = (parsed && parsed.numbering) || {};
            content = (parsed && Array.isArray(parsed.content)) ? parsed.content : [];
          } catch (e) {
            styles = {};
            numbering = {};
            content = [];
          }

          // includeImages 时，深度遍历文档 JSON，把 paraDrawing 里 blipFill.rasterImageId
          // 的 base64（data: URI）摘出来，替换为短 token，避免大段 base64 残留在
          // content 里随 payload 传输。图片数据单独放 images 数组带回插件侧写盘。
          // 注意：callCommand 函数体会被转译成字符串在编辑器环境 eval 运行，
          // 不能使用 typeof（会被 babel 换成未定义的 _typeof helper），
          // 也不能引用外部模块；参数经 Asc.scope 传入，类型判断用 x === Object(x) 等写法。
          let wantImages = false;
          try { wantImages = Asc.scope.includeImages === true; } catch (err0) { wantImages = false; }
          const images: any[] = [];
          if (wantImages) {
            let imageSeq = 0;
            const collectImages = function collectImages(node: any): void {
              if (!node || node !== Object(node)) return;
              if (Array.isArray(node)) {
                for (let i = 0; i < node.length; i++) collectImages(node[i]);
                return;
              }
              const bf = node.graphic && node.graphic.blipFill;
              if (node.type === 'paraDrawing' && bf) {
                const rid = bf.rasterImageId == null ? '' : String(bf.rasterImageId);
                if (rid && rid.indexOf('data:') === 0) {
                  imageSeq += 1;
                  const token = '__ONLY_IMG_TOKEN_' + imageSeq + '__';
                  images.push({ token: token, base64: rid });
                  bf.rasterImageId = token;
                }
              }
              for (const k in node) {
                const v = node[k];
                if (v && v === Object(v)) collectImages(v);
              }
            };
            for (let i = 0; i < content.length; i++) collectImages(content[i]);
          }

          // [debug] 沙箱内统计，便于排查空返回值
          // 注意：此处只能返回序列化数据，blocks 在插件侧 resolve 里由共享纯函数构建，
          // 不能在 callCommand 内引用模块里的函数（函数体会被转字符串在隔离环境执行）。
          const paraCount = content.filter(function (it: any) { return it && it.type === 'paragraph'; }).length;
          const tableCount = content.filter(function (it: any) { return it && it.type === 'table'; }).length;
          const samplePara = content.find(function (it: any) { return it && it.type === 'paragraph'; }) || null;
          const sampleContentLen = samplePara && Array.isArray(samplePara.content) ? samplePara.content.length : -1;

          // §N 只数顶层段落（不含表格内段落，与执行端 GetElementsCount()/GetElement() 一致）：
          // 统计 ToJSON 内容中的顶层段落数，应与 GetElementsCount()/GetElement() 遍历正文得到的
          // 顶层段落数一致，据此校验 §N 与顶层段落索引是否对齐。
          if (paraCount !== all.length) {
            console.warn(
              '[doc-read] §N 计数(顶层段落)=%d 与正文顶层段落数=%d 不一致，可能存在 SDT/文本框等 body 外段落，需检查锚点↔段落对齐',
              paraCount,
              all.length
            );
          }
          console.log(
            '[doc-read] callCommand 收集完成: all=%d tables=%d content=%d (paragraph=%d table=%d) stylesKeys=%d numberingKeys=%d | 样例段落 contentLen=%d',
            all.length,
            tables.length,
            content.length,
            paraCount,
            tableCount,
            Object.keys(styles || {}).length,
            Object.keys(numbering || {}).length,
            sampleContentLen
          );

          // callCommand 回调只能返回字符串，不能返回对象。
          // 直接返回对象时 ONLYOFFICE 会丢失嵌套结构（只保留顶层计数），导致内容为空，
          // 因此这里必须 JSON.stringify 序列化后返回，由插件侧 resolve 里 JSON.parse 还原。
          // 额外带出 content，供插件侧 resolve 里用 buildDocumentBlocks 构建 blocks。
          let payload = '';
          try {
            const topStableIds: string[] = [];
            try {
              const nEl = doc.GetElementsCount();
              for (let ei = 0; ei < nEl; ei++) {
                const el = doc.GetElement(ei);
                if (!el) continue;
                let kind = '';
                try { kind = String((el.GetClassType && el.GetClassType()) || '').toLowerCase(); } catch (e) { kind = ''; }
                if (!kind) {
                  if (el.GetRowsCount && el.GetColumnsCount && el.GetCell) kind = 'table';
                  else if (el.AddText && el.GetText) kind = 'paragraph';
                }
                if (kind !== 'paragraph') continue;
                let stable = '';
                try {
                  const pid = el.GetParaId();
                  if (typeof pid === 'number' && pid > 0) stable = String(pid);
                } catch (e) { /* ignore */ }
                if (!stable) {
                  try {
                    const iid = el.GetInternalId();
                    if (iid != null && String(iid).trim()) stable = String(iid).trim();
                  } catch (e) { /* ignore */ }
                }
                topStableIds.push(stable ? stable.toLowerCase() : '');
              }
            } catch (e) { /* ignore */ }
            payload = JSON.stringify({ styles, numbering, content, images, topStableIds });
          } catch (e) {
            payload = JSON.stringify({ styles: {}, numbering: {}, content: [], images: [], topStableIds: [], error: 'stringify-failed' });
          }
          console.log('[doc-read] callCommand payload 长度=%d images=%d', payload.length, images.length);
          return payload;
        },
        false,
        true,
        (returnValue: any) => {
          const isStr = typeof returnValue === 'string';
          let summary: any = { type: typeof returnValue };
          if (isStr) {
            summary.len = returnValue.length;
            summary.preview = returnValue.slice(0, 200);
          } else if (returnValue && typeof returnValue === 'object') {
            summary.blocks = Array.isArray(returnValue.content) ? returnValue.content.length : returnValue.content;
            summary.stylesKeys = Object.keys(returnValue.styles || {}).length;
            summary.numberingKeys = Object.keys(returnValue.numbering || {}).length;
          } else {
            summary.value = returnValue;
          }
          console.log('[doc-read] callCommand 回调返回:', JSON.stringify(summary));
          try {
            // ONLYOFFICE 可能对返回的字符串再次转义（嵌套 JSON），逐层 JSON.parse 直到还原为对象
            let val: any = returnValue;
            let guard = 0;
            while (typeof val === 'string' && guard++ < 5) {
              try {
                val = JSON.parse(val);
              } catch (e) {
                break; // 不是 JSON（或已是最终字符串），停止解析
              }
            }
            // 在插件上下文（resolve 回调）里用共享纯函数构建 blocks——此处可安全引用模块函数
            const blocks = buildDocumentBlocks(val && val.content);
            const topStableIds: string[] =
              val && Array.isArray(val.topStableIds)
                ? val.topStableIds
                : val && Array.isArray(val.topParaIds)
                  ? val.topParaIds.map((n: number) => (n > 0 ? String(n).toLowerCase() : ''))
                  : [];
            let pi = 0;
            for (const block of blocks) {
              if (block.kind === 'paragraph') {
                const sid = topStableIds[pi];
                if (sid) block.stableId = sid;
                pi++;
              }
            }
            // includeImages 时把沙箱内摘出的 base64 图片写入项目文件夹（/images/<hash>.png，
            // imageCache 按 hash 去重），建立 token → 文件路径 映射，供锚点渲染输出真实路径。
            const imagePathMap = new Map<string, string>();
            const imgs = val && Array.isArray(val.images) ? val.images : [];
            (async () => {
              try {
                for (const img of imgs) {
                  if (!img || !img.token || !img.base64) continue;
                  try {
                    const path = await image.set(img.base64);
                    if (path) imagePathMap.set(img.token, path);
                  } catch (e) {
                    console.warn('[doc-read] 图片写入项目文件夹失败:', img.token, e);
                  }
                }
                resolve({ styles: val && val.styles, numbering: val && val.numbering, blocks, imagePathMap });
              } catch (e) {
                reject(e);
              }
            })();
          } catch (e) {
            reject(e);
          }
        }
      );
    } catch (e) {
      reject(e);
    }
  });
}

/**
 * 获取文档全文内容（LLM 友好的锚点文本）。
 *
 * 统一约定：
 *   - §N 只对【顶层段落】计数（表格内段落不占用编号、不单独输出 § 行），
 *     保证 §N 与正文顶层段落数组（GetElementsCount()/GetElement() 遍历，不含表格内段落、不含页眉/页脚）
 *     的索引一一对应；
 *   - Tn 单独对表格计数。
 *
 * @param options.includeImages 为 true 时，把文档中的图片（blipFill.rasterImageId 的
 *        base64）提取保存到项目文件夹（/images/<hash>.png），正文图片位置以
 *        `[§N|IMG] ![imageN](文件路径)` 形式返回真实路径，供后续工具读取。
 *        默认 false，仅输出 `[§N|IMG:placeholder]` 占位符。
 */
export const getDocumentContent = async (options?: { includeImages?: boolean }): Promise<string> => {
  const includeImages = !!(options && options.includeImages);
  console.log('[doc-read] getDocumentContent 开始, includeImages=%s', includeImages);
  try {
    const data = await getAnchoredData(includeImages);
    console.log('[doc-read] getAnchoredData 结果:', {
      hasData: !!data,
      blocksIsArray: !!(data && Array.isArray(data.blocks)),
      blocksLength: data && Array.isArray(data.blocks) ? data.blocks.length : null,
      paraCount: data && Array.isArray(data.blocks) ? data.blocks.filter((b: any) => b && b.kind === 'paragraph').length : null,
      tableCount: data && Array.isArray(data.blocks) ? data.blocks.filter((b: any) => b && b.kind === 'table').length : null,
      stylesKeys: data ? Object.keys(data.styles || {}).length : null,
      numberingKeys: data ? Object.keys(data.numbering || {}).length : null,
    });
    if (data && Array.isArray(data.blocks) && data.blocks.length > 0) {
      const text = convertBlocksToAnchoredText(data.styles, data.numbering, data.blocks, {
        imagePathMap: data.imagePathMap,
      });
      console.log(
        '[doc-read] convertBlocksToAnchoredText 结果: length=%d preview=%s',
        text ? text.length : 0,
        text ? JSON.stringify(text.slice(0, 300)) : '(empty)'
      );
      if (text) return text;
      console.warn('[doc-read] 锚点文本为空：blocks 有内容但渲染后为空（可能全是空段落 / 无文本段落）');
    } else {
      console.warn(
        '[doc-read] getDocumentContent 提前返回(条件不满足): hasData=%o blocksIsArray=%s blocksLength=%s',
        data,
        !!(data && Array.isArray(data.blocks)),
        data && Array.isArray(data.blocks) ? data.blocks.length : null
      );
    }
  } catch (e) {
    console.error('[doc-read] getAnchoredData 抛异常:', e);
  }
  return '';
};

/**
 * 读取文档中已存在的内置标题样式（Title / Heading 1-6）。
 *
 * 用于「快路径」：若文档已经用内置标题样式排版，直接复用其结构（标题 + 各级标题），
 * 避免再走大模型分析。仅统计正文【顶层段落】（GetElementsCount()/GetElement() 遍历，
 * 避开页眉/页脚与表格内段落，与 getAnchoredData / setParagraphStyle 一致）。
 *
 * @returns 检测到至少一个内置标题时返回 { title, headings }；否则返回 null（走大模型兜底）。
 */
export const getDocumentStructure = async (): Promise<{
  title: string;
  headings: { level: number; text: string; index: number }[];
} | null> => {
  try {
    // callCommand 只能返回字符串，故在隔离上下文里先 JSON 序列化，插件侧再还原。
    const payload = await runCommand(() => {
      const doc = Api.GetDocument();
      // 收集正文顶层段落（函数体需内联在 runCommand 内，隔离环境无法引用外部模块函数）
      const paragraphs = (function collect(d: any): any[] {
        const out: any[] = [];
        try {
          const n = d.GetElementsCount();
          for (let ei = 0; ei < n; ei++) {
            const el = d.GetElement(ei);
            if (!el) continue;
            let kind = '';
            try { kind = String((el.GetClassType && el.GetClassType()) || '').toLowerCase(); } catch (e) { kind = ''; }
            if (!kind) {
              if (el.GetRowsCount && el.GetColumnsCount && el.GetCell) kind = 'table';
              else if (el.AddText && el.GetText) kind = 'paragraph';
            }
            if (kind === 'paragraph') out.push(el);
          }
        } catch (e) {
          try { return d.GetAllParagraphs() || []; } catch (e2) { return []; }
        }
        return out;
      })(doc);

      let title = '';
      const headings: { level: number; text: string; index: number }[] = [];
      let index = 0;

      paragraphs.forEach((p: any) => {
        let text = '';
        try { text = String((p.GetText && p.GetText()) || '').trim(); } catch (e) { text = ''; }
        if (!text) return;

        let styleName = '';
        try {
          const st = p.GetStyle();
          styleName = String((st && st.GetName && st.GetName()) || '').toLowerCase();
        } catch (e) { styleName = ''; }

        // 归一化：去掉空白/符号，兼容英文 heading1 / h1 / 中文「标题1」
        const norm = styleName.replace(/[^a-z0-9\u4e00-\u9fa5]/gi, '').toLowerCase();
        if (norm === 'title' || norm === '标题' || norm === 'documenttitle') {
          if (!title) title = text;
          return;
        }
        const m = norm.match(/^heading(\d+)$/) || norm.match(/^h(\d+)$/) || norm.match(/^标题(\d+)$/);
        if (m) {
          const level = parseInt(m[1], 10);
          if (level >= 1 && level <= 6) {
            headings.push({ level, text, index: index++ });
          }
        }
      });

      return JSON.stringify({ title, headings });
    });

    if (typeof payload === 'string') {
      let val: any = payload;
      let guard = 0;
      while (typeof val === 'string' && guard++ < 5) {
        try { val = JSON.parse(val); } catch (e) { break; }
      }
      if (val && Array.isArray(val.headings) && val.headings.length > 0) {
        return { title: val.title || '', headings: val.headings };
      }
    }
    return null;
  } catch (e) {
    console.error('[doc-read] getDocumentStructure 失败，回退大模型分析:', e);
    return null;
  }
};

/**
 * 获取当前选中内容（OOXML 的降级实现）。
 *
 * 说明：ONLYOFFICE 插件 API 无 getOoxml 方法，这里返回选中内容的 HTML；
 * 未选中任何内容时返回整个文档 HTML。
 */
export const getOoxml = async (): Promise<string> => {
  try {
    const html = await callMethod<string>('GetSelectedContent', ['html']);
    if (html) return html;
  } catch (e) {
    // 未选中或方法不支持，降级为文档全文
  }
  try {
    const html = await callMethod<string>('GetFileHTML', []);
    return html || '';
  } catch (e) {
    return '';
  }
};

/**
 * 用指定内容替换整个文档（OOXML 的降级实现）。
 *
 * 说明：无法解析 OOXML，若内容为 HTML 则剥离标签后按纯文本重建文档；
 * 这是一个有损实现，主要用于文本型内容更新。
 */
export const updateOoxml = async (ooxml: string): Promise<void> => {
  const text = typeof ooxml === 'string'
    ? ooxml.replace(/<[^>]+>/g, '').trim()
    : String(ooxml);
  await updateDocumentContent(text);
};

/**
 * 用纯文本/多行内容替换整个文档。
 */
export const updateDocumentContent = async (content: string): Promise<void> => {
  if (!content) return;
  const lines = content.split(/\r?\n/);
  setScope({ lines });
  await runCommand(() => {
    const doc = Api.GetDocument();
    doc.RemoveAllElements();
    const elements = Asc.scope.lines.map((t: string) => {
      const p = Api.CreateParagraph();
      p.AddText(t || '');
      return p;
    });
    doc.InsertContent(elements);
  });
};
