/**
 * parse-word.ts — Node.js 版 Word (.docx) 解析器
 *
 * 将 DOCX 文件解析为 Markdown，等价于浏览器端 packages/chat-list/utils/file.ts 的 parseWord。
 *
 * 流程:
 *   filePath / Buffer → base64 → JSZip 解压 → Flat OPC XML
 *     → @xmldom/xmldom 解析 → ooxml-to-latex 转换公式 → Markdown
 *
 * 图片默认为 base64 内联，也可通过 onProcessImage 回调自定义处理（如保存到 images/ 目录）。
 */

import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { parse as parseOMML } from './ooxml-to-latex/index';

// ─── 类型定义 ────────────────────────────────────────────────

export interface ParseWordOptions {
  /** 图片输出模式: base64 内联 | skip 跳过，默认 base64 */
  imageMode?: 'base64' | 'skip';
  /** 自定义图片处理器，返回图片的引用 URL/Markdown 路径 */
  onProcessImage?: (data: {
    /** 完整 data URI，如 data:image/png;base64,xxx */
    base64: string;
    /** 原始二进制数据 */
    buffer: Buffer;
    /** docx 内路径，如 media/image1.png */
    path: string;
    /** MIME 类型 */
    mimeType: string;
    /** 图片名 */
    imageName: string;
  }) => Promise<string>;
  /** 图片输出目录（当使用内置图片保存逻辑时，相对于工作目录） */
  imagesDir?: string;
}

export interface CommentData {
  id: string;
  text: string;
  author?: string;
  date?: string;
}

export interface ParseWordResult {
  /** Markdown 文本 */
  markdown: string;
  /** 提取的图片信息 */
  images: Array<{
    name: string;
    base64: string;
    buffer: Buffer;
    mimeType: string;
  }>;
}

// ─── 工具函数 ────────────────────────────────────────────────

/**
 * 获取文件扩展名对应的 MIME 类型
 */
function getMimeType(ext: string): string {
  const map: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.bmp': 'image/bmp',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.emf': 'image/x-emf',
    '.wmf': 'image/x-wmf',
  };
  return map[ext] || 'image/png';
}

// ─── Flat OPC 构建（移植自 word-to-ooxml.ts）────────────────

/**
 * 移除 XML 声明
 */
function removeXmlDeclaration(xmlContent: string): string {
  if (!xmlContent) return xmlContent;
  return xmlContent
    .replace(/<\?xml\s+version\s*=\s*["'][\d.]+["']\s+encoding\s*=\s*["'][^"']+["']\s*\?>\s*/gi, '')
    .replace(/<\?xml\s+version\s*=\s*["'][\d.]+["']\s+standalone\s*=\s*["'][^"']+["']\s*\?>\s*/gi, '')
    .replace(/<\?xml\s+version\s*=\s*["'][\d.]+["']\s*\?>\s*/gi, '')
    .replace(/<\?xml[^?]*\?>\s*/gi, '')
    .trim();
}

/**
 * 将 JSZip 实例构建为 Flat OPC XML 字符串
 */
async function buildFlatOpcXml(zip: JSZip): Promise<string> {
  let flatOpcXml = `<?xml version="1.0" standalone="yes"?>
<?mso-application progid="Word.Document"?>
<pkg:package xmlns:pkg="http://schemas.microsoft.com/office/2006/xmlPackage">`;

  // _rels/.rels
  const relsContent = await zip.file('_rels/.rels')?.async('text');
  if (relsContent) {
    flatOpcXml += `
    <pkg:part pkg:name="/_rels/.rels" pkg:contentType="application/vnd.openxmlformats-package.relationships+xml" pkg:padding="512">
        <pkg:xmlData>
            ${removeXmlDeclaration(relsContent)}
        </pkg:xmlData>
    </pkg:part>`;
  }

  // word/document.xml
  const documentContent = await zip.file('word/document.xml')?.async('text');
  if (documentContent) {
    flatOpcXml += `
    <pkg:part pkg:name="/word/document.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml">
        <pkg:xmlData>
            ${removeXmlDeclaration(documentContent)}
        </pkg:xmlData>
    </pkg:part>`;
  }

  // word/styles.xml
  const stylesContent = await zip.file('word/styles.xml')?.async('text');
  if (stylesContent) {
    flatOpcXml += `
    <pkg:part pkg:name="/word/styles.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml">
        <pkg:xmlData>
            ${removeXmlDeclaration(stylesContent)}
        </pkg:xmlData>
    </pkg:part>`;
  }

  // word/fontTable.xml
  const fontTableContent = await zip.file('word/fontTable.xml')?.async('text');
  if (fontTableContent) {
    flatOpcXml += `
    <pkg:part pkg:name="/word/fontTable.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml">
        <pkg:xmlData>
            ${removeXmlDeclaration(fontTableContent)}
        </pkg:xmlData>
    </pkg:part>`;
  }

  // word/settings.xml
  const settingsContent = await zip.file('word/settings.xml')?.async('text');
  if (settingsContent) {
    flatOpcXml += `
    <pkg:part pkg:name="/word/settings.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml">
        <pkg:xmlData>
            ${removeXmlDeclaration(settingsContent)}
        </pkg:xmlData>
    </pkg:part>`;
  }

  // word/webSettings.xml
  const webSettingsContent = await zip.file('word/webSettings.xml')?.async('text');
  if (webSettingsContent) {
    flatOpcXml += `
    <pkg:part pkg:name="/word/webSettings.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.wordprocessingml.webSettings+xml">
        <pkg:xmlData>
            ${removeXmlDeclaration(webSettingsContent)}
        </pkg:xmlData>
    </pkg:part>`;
  }

  // word/_rels/document.xml.rels
  const wordRelsContent = await zip.file('word/_rels/document.xml.rels')?.async('text');
  if (wordRelsContent) {
    flatOpcXml += `
    <pkg:part pkg:name="/word/_rels/document.xml.rels" pkg:contentType="application/vnd.openxmlformats-package.relationships+xml" pkg:padding="256">
        <pkg:xmlData>
            ${removeXmlDeclaration(wordRelsContent)}
        </pkg:xmlData>
    </pkg:part>`;
  }

  // word/theme/theme1.xml
  const themeContent = await zip.file('word/theme/theme1.xml')?.async('text');
  if (themeContent) {
    flatOpcXml += `
    <pkg:part pkg:name="/word/theme/theme1.xml" pkg:contentType="application/vnd.openxmlformats-officedocument.theme+xml">
        <pkg:xmlData>
            ${removeXmlDeclaration(themeContent)}
        </pkg:xmlData>
    </pkg:part>`;
  }

  // 图片 / 媒体文件
  const mediaFiles = Object.keys(zip.files).filter(
    (fileName) => fileName.startsWith('word/media/') && !zip.files[fileName].dir
  );

  for (const mediaFile of mediaFiles) {
    const mediaContent = await zip.file(mediaFile)?.async('base64');
    if (mediaContent) {
      const extension = mediaFile.split('.').pop()?.toLowerCase();
      const contentType = getMimeType(extension ? `.${extension}` : '');

      flatOpcXml += `
    <pkg:part pkg:name="/${mediaFile}" pkg:contentType="${contentType}" pkg:compression="store">
        <pkg:binaryData>
            ${mediaContent}
        </pkg:binaryData>
    </pkg:part>`;
    }
  }

  flatOpcXml += '\n</pkg:package>';
  return flatOpcXml;
}

// ─── OOXML → Markdown 转换器（移植自 word-to-latex.tsx）─────

class OOXMLConverter {
  images: Record<string, string>;
  imageBuffers: Record<string, Buffer>;
  relationshipMap: Record<string, string>;
  imageCounter: number;
  bookmarkCounter: number;
  listNumberingMap: Map<string, number>;
  currentListItemNumber: number | null;
  imageOutputMode: 'base64' | 'skip';
  onProcessImage?: ParseWordOptions['onProcessImage'];
  commentsMap: Record<string, CommentData>;
  collectedImages: ParseWordResult['images'];

  constructor() {
    this.images = {};
    this.imageBuffers = {};
    this.relationshipMap = {};
    this.imageCounter = 1;
    this.bookmarkCounter = 1;
    this.listNumberingMap = new Map();
    this.currentListItemNumber = null;
    this.imageOutputMode = 'base64';
    this.commentsMap = {};
    this.collectedImages = [];
  }

  setImageMode(mode: 'base64' | 'skip') {
    this.imageOutputMode = mode;
  }

  parseRelationships(relsXml: string) {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(relsXml, 'text/xml');
      const relationships = doc.getElementsByTagName('Relationship');
      const map: Record<string, string> = {};

      for (let i = 0; i < relationships.length; i++) {
        const rel = relationships[i];
        const id = rel.getAttribute('Id');
        const target = rel.getAttribute('Target');
        const type = rel.getAttribute('Type');

        if (type && type.includes('image')) {
          if (id && target) {
            map[id] = target;
          }
        }
      }

      return map;
    } catch (error) {
      console.error('Parse relationships failed:', error);
      return {};
    }
  }

  parseComments(commentsXml: string): Record<string, CommentData> {
    if (!commentsXml) return {};
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(commentsXml, 'text/xml');
      const comments = doc.getElementsByTagName('w:comment');
      const map: Record<string, CommentData> = {};

      for (let i = 0; i < comments.length; i++) {
        const comment = comments[i];
        const id = comment.getAttribute('w:id');
        const author = comment.getAttribute('w:author');
        const date = comment.getAttribute('w:date');

        let text = '';
        const tNodes = comment.getElementsByTagName('w:t');
        for (let j = 0; j < tNodes.length; j++) {
          text += tNodes[j].textContent || '';
        }

        if (id) {
          map[id] = { id, text, author: author || undefined, date: date || undefined };
        }
      }

      return map;
    } catch (error) {
      console.error('Parse comments failed:', error);
      return {};
    }
  }

  async parseFlatOpc(xmlContent: string): Promise<string> {
    try {
      if (!xmlContent || !xmlContent.includes('<pkg:package')) {
        return xmlContent;
      }
      const parser = new DOMParser();
      const doc = parser.parseFromString(xmlContent, 'text/xml');

      const pkgNs = 'http://schemas.microsoft.com/office/2006/xmlPackage';
      const parts = doc.getElementsByTagNameNS(pkgNs, 'part');

      let documentXml = '';
      let relsXml = '';
      let commentsXml = '';
      this.images = {};
      this.imageBuffers = {};

      for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        const name = part.getAttributeNS(pkgNs, 'name');

        if (name === '/word/document.xml') {
          const xmlData = part.getElementsByTagNameNS(pkgNs, 'xmlData')[0];
          if (xmlData) {
            let contentNode: any = null;
            for (let j = 0; j < xmlData.childNodes.length; j++) {
              if (xmlData.childNodes[j].nodeType === 1) {
                contentNode = xmlData.childNodes[j];
                break;
              }
            }
            if (contentNode) {
              documentXml = new XMLSerializer().serializeToString(contentNode);
            }
          }
        } else if (name === '/word/_rels/document.xml.rels') {
          const xmlData = part.getElementsByTagNameNS(pkgNs, 'xmlData')[0];
          if (xmlData) {
            let contentNode: any = null;
            for (let j = 0; j < xmlData.childNodes.length; j++) {
              if (xmlData.childNodes[j].nodeType === 1) {
                contentNode = xmlData.childNodes[j];
                break;
              }
            }
            if (contentNode) {
              relsXml = new XMLSerializer().serializeToString(contentNode);
            }
          }
        } else if (name === '/word/comments.xml') {
          const xmlData = part.getElementsByTagNameNS(pkgNs, 'xmlData')[0];
          if (xmlData) {
            let contentNode: any = null;
            for (let j = 0; j < xmlData.childNodes.length; j++) {
              if (xmlData.childNodes[j].nodeType === 1) {
                contentNode = xmlData.childNodes[j];
                break;
              }
            }
            if (contentNode) {
              commentsXml = new XMLSerializer().serializeToString(contentNode);
            }
          }
        } else if (name && name.startsWith('/word/media/')) {
          const binaryData = part.getElementsByTagNameNS(pkgNs, 'binaryData')[0];
          if (binaryData && binaryData.textContent) {
            const relativePath = name.replace('/word/', '');
            const cleanBase64 = binaryData.textContent.replace(/\s+/g, '');
            this.images[relativePath] = cleanBase64;
            // 同时保存 Buffer 版本
            this.imageBuffers[relativePath] = Buffer.from(cleanBase64, 'base64') as Buffer;
          }
        }
      }

      if (!documentXml) {
        if (doc.getElementsByTagName('w:document').length > 0) {
          return xmlContent;
        }
        throw new Error('未找到 document.xml 或有效的 Flat OPC 结构');
      }

      if (relsXml) {
        this.relationshipMap = this.parseRelationships(relsXml);
      }

      if (commentsXml) {
        this.commentsMap = this.parseComments(commentsXml);
      }

      return documentXml;
    } catch (error: any) {
      console.error('Flat OPC parse failed:', error);
      throw new Error(`Flat OPC parse failed: ${error.message}`);
    }
  }

  async convertFromXml(ooxml: string, options: ParseWordOptions = {}) {
    if (options.imageMode) {
      this.setImageMode(options.imageMode);
    }
    if (options.onProcessImage) {
      this.onProcessImage = options.onProcessImage;
    }
    const documentXml = await this.parseFlatOpc(ooxml);
    return await this.convertToMarkdown(documentXml);
  }

  async processImage(embedId: string, altText = '') {
    if (this.imageOutputMode === 'skip') {
      return '';
    }

    if (!this.relationshipMap[embedId]) {
      return `![${altText || 'Image'}](Image not found)`;
    }
    const imagePath = this.relationshipMap[embedId];
    const imageBase64 = this.images[imagePath];
    const imageBuffer = this.imageBuffers[imagePath];

    if (!imageBase64) {
      return `![${altText || 'Image'}](Image not found)`;
    }

    const imageName = `image${this.imageCounter}`;
    this.imageCounter++;

    let ext = '.png';
    const match = imagePath.match(/\.(\w+)$/);
    if (match) {
      ext = match[0].toLowerCase();
    }

    const mimeType = getMimeType(ext);

    // 收集图片信息
    if (imageBuffer) {
      this.collectedImages.push({
        name: imageName + ext,
        base64: `data:${mimeType};base64,${imageBase64}`,
        buffer: imageBuffer,
        mimeType,
      });
    }

    // 自定义处理器
    if (this.onProcessImage) {
      try {
        const url = await this.onProcessImage({
          base64: `data:${mimeType};base64,${imageBase64}`,
          buffer: imageBuffer || Buffer.from(imageBase64, 'base64'),
          path: imagePath,
          mimeType,
          imageName,
        });
        return `![${altText || imageName}](${url})`;
      } catch (error) {
        console.error('Custom image processing failed:', error);
      }
    }

    // 默认 base64 内联
    switch (this.imageOutputMode) {
      case 'base64':
        return `![${altText || imageName}](data:${mimeType};base64,${imageBase64})`;
      default:
        return `![${altText || imageName}](图片)`;
    }
  }

  extractImageIds(node: any) {
    const blips = node.getElementsByTagName('a:blip');
    const imageIds: string[] = [];

    for (let i = 0; i < blips.length; i++) {
      const blip = blips[i];
      const embedId = blip.getAttribute('r:embed') || blip.getAttribute('embed');
      if (embedId) {
        imageIds.push(embedId);
      }
    }

    return imageIds;
  }

  convertOMMLToLatex(mathNode: any) {
    const oMathXml = mathNode.toString();
    const latex = parseOMML(oMathXml);
    return latex;
  }

  processMath(node: any, type = 'inline') {
    const latex = this.convertOMMLToLatex(node);
    if (!latex) return '';

    if (type === 'block') {
      return `\n\\[\n${latex}\n\\]\n`;
    }
    return ` \\(${latex}\\) `;
  }

  private extractField(
    children: any[],
    beginIndex: number
  ): { placeholder: string; nextIndex: number } | null {
    let instrText = '';
    let cacheText = '';
    let inCache = false;
    let depth = 1;
    let j = beginIndex + 1;

    while (j < children.length && depth > 0) {
      const run = children[j] as any;
      if (run.nodeName !== 'w:r') {
        j++;
        continue;
      }

      const fc = run.getElementsByTagName('w:fldChar')[0];
      const instr = run.getElementsByTagName('w:instrText')[0];
      const wt = run.getElementsByTagName('w:t')[0];

      if (fc) {
        const type = fc.getAttribute('w:fldCharType');
        if (type === 'begin') depth++;
        else if (type === 'separate') inCache = true;
        else if (type === 'end') {
          depth--;
          if (depth === 0) {
            j++;
            break;
          }
        }
      } else if (instr) {
        instrText += instr.textContent ?? '';
      } else if (wt && inCache) {
        cacheText += wt.textContent ?? '';
      }

      j++;
    }

    const trimmed = instrText.trim();
    const refMatch = trimmed.match(/^(REF|PAGEREF)\s+(\S+)/i);

    if (!refMatch) {
      return { placeholder: cacheText, nextIndex: j };
    }

    const refType = refMatch[1].toUpperCase();
    const bookmarkName = refMatch[2];
    const display = cacheText || bookmarkName;

    const placeholder =
      refType === 'PAGEREF'
        ? `{PAGEREF:${bookmarkName}:"${display}"}`
        : `{REF:${bookmarkName}:"${display}"}`;

    return { placeholder, nextIndex: j };
  }

  extractParagraphText(node: any, listItemNumber: number | null = null) {
    let text = '';
    const children = node.childNodes;
    let i = 0;

    let bookmarkNumToUse: number | null = listItemNumber;

    while (i < children.length) {
      const child = children[i] as any;
      const nodeName = child.nodeName;

      // 书签开始
      if (nodeName === 'w:bookmarkStart') {
        const bookmarkName = child.getAttribute('w:name') || '';
        if (bookmarkName) {
          let num: number;
          if (bookmarkNumToUse !== null) {
            num = bookmarkNumToUse;
            bookmarkNumToUse = null;
          } else {
            num = this.bookmarkCounter++;
          }
          text += `{MARK:${bookmarkName}:${num}}`;
        }
        i++;
        continue;
      }

      // 评论开始
      if (nodeName === 'w:commentRangeStart') {
        const id = child.getAttribute('w:id');
        if (id) {
          const commentData = this.commentsMap[id];
          if (commentData) {
            let attrs = `id="${id}"`;
            if (commentData.author) attrs += ` author="${commentData.author}"`;
            if (commentData.date) attrs += ` date="${commentData.date}"`;
            if (commentData.text) {
              const escapedText = commentData.text.replace(/"/g, '"');
              attrs += ` text="${escapedText}"`;
            }
            text += `<comment ${attrs}>`;
          } else {
            text += `<comment id="${id}">`;
          }
        }
        i++;
        continue;
      }

      // 评论结束
      if (nodeName === 'w:commentRangeEnd') {
        const id = child.getAttribute('w:id');
        if (id) {
          text += `</comment>`;
        }
        i++;
        continue;
      }

      if (nodeName === 'w:r') {
        const fldChar = child.getElementsByTagName('w:fldChar')[0];
        if (fldChar && fldChar.getAttribute('w:fldCharType') === 'begin') {
          const fieldResult = this.extractField(children, i);
          if (fieldResult) {
            text += fieldResult.placeholder;
            i = fieldResult.nextIndex;
            continue;
          }
          i++;
          continue;
        }

        if (fldChar) {
          i++;
          continue;
        }

        const textNodes = child.getElementsByTagName('w:t');
        let runText = '';
        for (let j = 0; j < textNodes.length; j++) {
          runText += textNodes[j].textContent ?? '';
        }

        if (runText) {
          const rPr = child.getElementsByTagName('w:rPr')[0];
          if (rPr) {
            const bold = rPr.getElementsByTagName('w:b').length > 0;
            const italic = rPr.getElementsByTagName('w:i').length > 0;
            const uNodes = rPr.getElementsByTagName('w:u');
            const underline = uNodes.length > 0;
            const strike =
              rPr.getElementsByTagName('w:strike').length > 0 ||
              rPr.getElementsByTagName('w:dstrike').length > 0;

            if (bold) runText = ` **${runText}** `;
            if (italic) runText = ` _${runText}_ `;
            if (underline) {
              const uNode = uNodes[0] as any;
              const uType = uNode.getAttribute('w:val');
              if (uType && uType !== 'none' && uType !== 'single') {
                runText = `<u type="${uType}">${runText}</u>`;
              } else {
                runText = `<u>${runText}</u>`;
              }
            }
            if (strike) runText = `<s>${runText}</s>`;
          }
          text += runText;
        }
      } else if (nodeName === 'w:hyperlink') {
        const textNodes = child.getElementsByTagName('w:t');
        for (let j = 0; j < textNodes.length; j++) {
          text += textNodes[j].textContent ?? '';
        }
      } else if (nodeName === 'm:oMath') {
        text += this.processMath(child, 'inline');
      } else if (nodeName === 'm:oMathPara') {
        const mathNodes = child.getElementsByTagName('m:oMath');
        for (let j = 0; j < mathNodes.length; j++) {
          text += this.processMath(mathNodes[j], 'block');
        }
      }

      i++;
    }

    return text;
  }

  extractCellText(cell: Element) {
    let text = '';
    const paragraphs = cell.getElementsByTagName('w:p');

    for (let i = 0; i < paragraphs.length; i++) {
      text += this.extractParagraphText(paragraphs[i]);
      if (i < paragraphs.length - 1) {
        text += ' ';
      }
    }

    return text.trim() || ' ';
  }

  parseTable(tableNode: Element) {
    const rows = tableNode.getElementsByTagName('w:tr');
    if (rows.length === 0) return '';

    let tableMarkdown = '';
    let columnCount = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const cells = row.getElementsByTagName('w:tc');

      if (i === 0) {
        columnCount = cells.length;
      }

      let rowText = '|';
      for (let j = 0; j < cells.length; j++) {
        const cellText = this.extractCellText(cells[j]);
        rowText += ` ${cellText} |`;
      }
      tableMarkdown += rowText + '\n';

      if (i === 0) {
        tableMarkdown += '|' + ' --- |'.repeat(columnCount) + '\n';
      }
    }

    return tableMarkdown;
  }

  async convertToMarkdown(xmlContent: string) {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(xmlContent, 'text/xml');

      const body = doc.getElementsByTagName('w:body')[0];
      if (!body) {
        throw new Error('Document content not found');
      }

      let result = '';
      this.imageCounter = 1;
      this.bookmarkCounter = 1;
      this.listNumberingMap = new Map();
      this.collectedImages = [];

      const children = body.childNodes;
      for (let i = 0; i < children.length; i++) {
        const node = children[i] as any;
        if (node.nodeType !== 1) continue;

        const nodeName = node.nodeName.replace(/^w:/, '');

        // 表格
        if (nodeName === 'tbl') {
          result += this.parseTable(node) + '\n\n';
          continue;
        }

        // 块级公式
        if (nodeName === 'm:oMathPara') {
          const mathNodes = node.getElementsByTagName('m:oMath');
          for (let j = 0; j < mathNodes.length; j++) {
            result += this.processMath(mathNodes[j], 'block');
          }
          continue;
        }

        // 段落
        if (nodeName === 'p') {
          const styleNodes = node.getElementsByTagName('w:pStyle');
          const style = styleNodes.length > 0 ? styleNodes[0].getAttribute('w:val') || '' : '';

          const numPrNodes = node.getElementsByTagName('w:numPr');
          const isNumbered = numPrNodes.length > 0;

          let listNumber: number | null = null;
          if (isNumbered) {
            const numIdNode = numPrNodes[0].getElementsByTagName('w:numId')[0];
            const ilvlNode = numPrNodes[0].getElementsByTagName('w:ilvl')[0];
            const numId = numIdNode ? numIdNode.getAttribute('w:val') : null;
            const ilvl = ilvlNode ? parseInt(ilvlNode.getAttribute('w:val') || '0', 10) : 0;

            if (numId && ilvl === 0) {
              if (!this.listNumberingMap.has(numId)) {
                this.listNumberingMap.set(numId, 1);
              }
              listNumber = this.listNumberingMap.get(numId)!;
              this.listNumberingMap.set(numId, listNumber + 1);
            }
          }

          // 图片
          const imageIds = this.extractImageIds(node);
          for (const embedId of imageIds) {
            const imgMarkdown = await this.processImage(embedId);
            if (imgMarkdown) {
              result += imgMarkdown + '\n\n';
            }
          }

          let text = this.extractParagraphText(node, listNumber);
          text = text.trim();

          if (!text && imageIds.length === 0) continue;

          if (style == '1' || style == 'Heading1') {
            result += `# ${text}\n\n`;
          } else if (style == '2' || style == 'Heading2') {
            result += `## ${text}\n\n`;
          } else if (style == '3' || style == 'Heading3') {
            result += `### ${text}\n\n`;
          } else if (style == '4' || style == 'Heading4') {
            result += `#### ${text}\n\n`;
          } else if (style == '5' || style == 'Heading5') {
            result += `##### ${text}\n\n`;
          } else if (style == '6' || style == 'Heading6') {
            result += `###### ${text}\n\n`;
          } else if (isNumbered) {
            result += `1. ${text}\n`;
          } else if (text) {
            result += `${text}\n\n`;
          }
        }
      }

      return result.trim();
    } catch (error: any) {
      throw new Error(`Convert to markdown failed: ${error.message}`);
    }
  }

  reset() {
    this.images = {};
    this.imageBuffers = {};
    this.relationshipMap = {};
    this.imageCounter = 1;
    this.bookmarkCounter = 1;
    this.listNumberingMap = new Map();
    this.commentsMap = {};
    this.collectedImages = [];
  }
}

// ─── 公开 API ────────────────────────────────────────────────

/**
 * 从 Buffer 解析 DOCX 文件为 Markdown
 *
 * @param buffer - DOCX 文件的二进制内容
 * @param options - 解析选项
 * @returns ParseWordResult
 */
export async function parseWordBuffer(
  buffer: Buffer,
  options: ParseWordOptions = {}
): Promise<ParseWordResult> {
  // Buffer → JSZip → Flat OPC XML
  const zip = await JSZip.loadAsync(buffer as unknown as Uint8Array);
  const flatOpcXml = await buildFlatOpcXml(zip);

  // 3. Flat OPC XML → Markdown
  const converter = new OOXMLConverter();
  const markdown = await converter.convertFromXml(flatOpcXml, options);

  return {
    markdown,
    images: converter.collectedImages,
  };
}

/**
 * 从文件路径解析 DOCX 文件为 Markdown
 *
 * @param filePath - DOCX 文件路径
 * @param options - 解析选项
 * @returns ParseWordResult
 */
export async function parseWordFile(
  filePath: string,
  options: ParseWordOptions = {}
): Promise<ParseWordResult> {
  const buffer = fs.readFileSync(filePath);
  return parseWordBuffer(buffer, options);
}

/**
 * 创建默认的图片处理器：将图片保存到指定目录
 *
 * 返回一个 onProcessImage 回调函数，将 DOCX 中的图片写入本地目录，
 * 并返回相对于 outputDir 的引用路径。
 *
 * @param imagesDir - 图片保存目录的绝对路径
 * @param outputDir - Markdown 文件输出目录（用于计算相对路径引用），默认为 imagesDir
 * @returns onProcessImage 回调
 */
export function createImageSaver(
  imagesDir: string,
  outputDir?: string
): (data: {
  base64: string;
  buffer: Buffer;
  path: string;
  mimeType: string;
  imageName: string;
}) => Promise<string> {
  // 确保目录存在
  fs.mkdirSync(imagesDir, { recursive: true });

  return async ({ buffer, mimeType, imageName }) => {
    const ext = mimeType.split('/')[1] || 'png';
    // 处理 jpeg → jpg
    const safeExt = ext === 'jpeg' ? 'jpg' : ext;
    const fileName = `${imageName}.${safeExt}`;
    const filePath = path.join(imagesDir, fileName);

    fs.writeFileSync(filePath, buffer);

    // 返回相对路径引用
    if (outputDir) {
      return path.relative(outputDir, filePath);
    }
    return fileName;
  };
}