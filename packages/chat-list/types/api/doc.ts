import { WordStyleConfig } from "../word-style";
import { ITableOption } from "./sheet";
import { TableStyle as BuiltinTableStyle } from "../table-styles";

export interface IChatWithPromptOptions {
    prompt: string;
    temperature: number;
}

export interface IInsertTextOption {
    // 纯文本
    text?: string;
    type?: 'text' | 'html' | 'title' | 'paragraph' | 'markdown' | 'ooxml' | 'svg';
    position?: 'End' | 'After' | 'Replace';
    style?: WordStyleConfig
    /**
     * 可选锚点（§N / Tn / §0）。不提供时在光标位置插入（光标处切分段落、有选区则替换）。
     */
    anchor?: string;
}

interface BaseStyle {
    fontSize: number;
    lineSpacing: number;
    lineSpacingUnit?: 'lines' | 'points';
    fontFamily: string;
    spacingBefore: number;
    spacingAfter: number;
    spacingUnit?: 'lines' | 'points';
    fontWeight: string;
    color: string;
    textAlignment?: 'left' | 'center' | 'right' | 'justify';
    skipEmptyParagraphs?: boolean;
}

// 普通段落样式接口
export interface ParagraphStyle extends BaseStyle {
    skipTables?: boolean;
    skipLists?: boolean;
    firstLineIndent: number;
    firstLineIndentUnit?: 'characters' | 'points';
}

// 表格样式接口（无首行缩进）
export interface TableStyle extends BaseStyle {
    // 表格样式不需要首行缩进
}


// 列表编号格式类型
export type ListNumberFormat =
    | 'arabic'          // 阿拉伯数字：1, 2, 3...
    | 'upperRoman'      // 大写罗马数字：I, II, III...
    | 'lowerRoman'      // 小写罗马数字：i, ii, iii...
    | 'upperLetter'     // 大写字母：A, B, C...
    | 'lowerLetter'     // 小写字母：a, b, c...、

// 项目符号格式类型  
export type ListBulletFormat =
    | 'bullet'          // 实心圆点 •
    | 'none'            // 无符号
    | 'square'          // 方形 ■
    | 'diamond'         // 菱形 ♦
    | 'arrow'           // 箭头 →
    | 'checkmark'       // 复选标记 ✓

// 列表类型
export type ListType = 'numbered' | 'bulleted';

type CustomNumberFormat = {
    format: ListNumberFormat;
    prefix?: string;
    suffix?: string;
    // template?: string;
}

// 列表样式接口（使用左缩进）
interface ListStyle extends BaseStyle {
    leftIndent?: number;
    leftIndentUnit?: 'characters' | 'points';
    listType?: ListType;                    // 列表类型：编号列表或项目符号列表
    numberFormat?: ListNumberFormat | CustomNumberFormat;        // 编号格式（仅用于编号列表）
    bulletFormat?: ListBulletFormat;        // 项目符号格式（仅用于项目符号列表）
    startNumber?: number;                   // 起始编号（仅用于编号列表）
    levelFormat?: {                         // 多级列表格式配置
        [level: number]: {
            numberFormat?: ListNumberFormat | CustomNumberFormat;
            bulletFormat?: ListBulletFormat;
        };
    };
}

export interface ReplacementResult {
    success: boolean;
    successCount: number;
    failedReplacements: Array<{
        oldText: string;
        newText: string;
        comment?: string;
        reason: string;
    }>;
    message?: string;
}

export interface EquationNumberingOptions {
    numberFormat?: string; // '(1)', '[1]'
    chapterMode?: boolean;
    label?: string;
}

export type AlignValue = 'start' | 'center' | 'end' | 'both';

export type ParagraphRole =
    | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6'
    | 'title' | 'subtitle'
    | 'body'
    | 'list_bullet'
    | 'list_number';

export interface ParagraphStyleProps {
    fontFamily?: string;
    fontSize?: number;   // 磅 (pt)
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    color?: string;   // '#RRGGBB'
    alignment?: AlignValue;
    spaceBefore?: number;   // pt
    spaceAfter?: number;   // pt
    lineSpacing?: number;   // 倍数，如 1.5
    firstLineIndent?: number;   // pt，正值首行缩进，负值悬挂缩进
    leftIndent?: number;   // pt
    rightIndent?: number;   // pt
    keepWithNext?: boolean;
    pageBreakBefore?: boolean;
}

export interface IApplyStyleCommand {
    action: 'apply_style';
    anchor: string;
    /**
     * 先应用 Word 内置样式基线（可选）
     * 不传则只做属性 patch，保留段落现有样式
     */
    role?: ParagraphRole;
    /**
     * 精细属性覆盖（可选，与 role 独立）
     */
    props?: ParagraphStyleProps;
}

export type IDocCommand =
    | { action: 'replace_text'; anchor: string; new_text: string }
    | IApplyStyleCommand
    | { action: 'insert_element'; anchor: string; style: string; text: string; position?: 'before' | 'after' }
    | { action: 'delete'; anchor: string }
    | { action: 'replace_cell'; anchor: string; col: number; new_text: string }
    | { action: 'add_comment'; anchor: string; text: string; comment: string }
    | { action: 'get_style'; anchor: string; style?: WordStyleConfig }
    | { action: 'ensure_bookmark'; anchor: string; bookmarkName?: string; existed?: boolean }
    | { action: 'add_cross_ref'; anchor: string; text: string; bookmarkName: string; displayText?: string; superscript?: boolean }
    | { action: 'focus'; anchor: string; col?: number }
    | { action: 'insert_page_break'; anchor: string; position?: 'before' | 'after' }
    | {
        action: 'set_page_layout';
        anchor?: string;
        orientation?: 'landscape' | 'portrait';
        margin_top?: number;
        margin_bottom?: number;
        margin_left?: number;
        margin_right?: number;
        paper_size?: string;
      }
    | {
        action: 'insert_toc';
        anchor: string;
        min_level?: number;
        max_level?: number;
        title?: string;
      }
    | {
        action: 'insert_chart';
        anchor: string;
        position?: 'before' | 'after';
        chart_kind: string;
        title?: string;
        categories?: (string | number)[];
        series: Array<{
          name: string;
          values: number[];
          x_values?: number[];
        }>;
      };

export interface IDocCommandResult {
    success: boolean;
    message: string;
    applied: IDocCommand[];
    failed: Array<{ command: IDocCommand; reason: string }>;
}


export interface IDocCommentReply {
    id: string;
    content: string;
    authorName: string;
    authorEmail: string;
    date: string | Date;
}

export interface IDocComment {
    id: string;
    content: string;
    authorName: string;
    authorEmail: string;
    date: string | Date;
    resolved: boolean;
    annotatedText: string;
    replies: IDocCommentReply[];
}

export interface IDocCommentReplyItem {
    commentId: string;
    replyText: string;
}

export interface IDocCommentReplyResult {
    commentId: string;
    success: boolean;
    error?: string;
}

export interface IDocService {
    insertTable: (value: string[][], options: ITableOption) => Promise<void>;
    insertText: (value: string, opitions?: IInsertTextOption) => Promise<void>;
    insertFileFromBase64?: (base64String: string, position?: 'End' | 'After' | 'Replace') => Promise<void>;
    insertFootnote: (footnote: Footnote) => Promise<void>;
    generateDocumentReferences: (options?: any) => Promise<any>;
    insertImage: (base64: string, width?: number, height?: number, altTitle?: string, altDescription?: string, position?: string) => Promise<void>;
    getSelectedText: () => Promise<string>;
    registSelectEvent?: (callback: (text: string, type?: string) => void) => () => void;
    showSidePanel: (name: string, type: string) => Promise<void>;
    getSelectedImageInfo: () => Promise<{ title: string, description: string, src: string }>;
    deselect: () => void;
    insertTitle: (title: string, headingLevel: number) => Promise<void>;
    insertParagraph: (text?: string | string[]) => Promise<void>;
    removeLineBreaks: () => Promise<void>;
    openDialog: (url: string, options?: any, callback?: (result: any) => void) => Promise<void>;
    runScript: (script: string) => Promise<any>;
    setTitleStyle: (headerText: string, options: {
        level: number,
        fontSize: number, // pt
        lineSpacing: number, // 行距，根据lineSpacingUnit决定单位
        lineSpacingUnit?: 'lines' | 'points', // 行距单位，默认为points
        fontFamily: string,
        spacingBefore: number, // 段前间距
        spacingAfter: number, // 段后间距
        spacingUnit?: 'lines' | 'points', // 间距单位，默认为points
        fontWeight: string,
        color: string,
        textAlignment?: 'left' | 'center' | 'right' | 'justify',
    }) => Promise<void>;
    setParagraphStyle: (options: ParagraphStyle) => Promise<void>;
    setTableStyle: (options: { theme: string; config: BuiltinTableStyle }) => Promise<void>;
    setListStyle: (options: ListStyle) => Promise<void>;
    replaceTextAndComment?: (replacements: { oldText: string, newText: string, comment?: string }[]) => Promise<ReplacementResult>;
    setImageStyle: (option: {
        alignment: "left" | "center" | "right"
        width?: number
        height?: number
        caption?: boolean
    }) => Promise<void>;
    addEquationNumbering?: (options: EquationNumberingOptions) => Promise<void>;
    batchAddEquationNumbering?: (options: EquationNumberingOptions) => Promise<void>;

    getOoxml?: () => Promise<string>;
    updateOoxml?: (ooxml: string) => Promise<void>;

    getDocumentContent: (options?: { includeImages?: boolean }) => Promise<string>;
    updateDocumentContent?: (content: string) => Promise<void>;

    getDocumentStructure?: () => Promise<{
        title: string;
        headings: { level: number; text: string; index: number }[];
    } | null>;

    moveCursor?: (anchorText: string) => Promise<void>;

    executeCommands?: (commands: IDocCommand[]) => Promise<IDocCommandResult>;
    /**
     * 提取 Word 图片并存入虚拟文件系统。
     * - scope 'selection'（默认）：当前选区中的内嵌图片
     * - scope 'anchor'：指定 §N 段落中的内嵌图片（需传 anchor）
     * - scope 'all'：整篇文档的所有媒体图片
     */
    extractImages?: (options?: { anchor?: string; scope?: 'selection' | 'anchor' | 'all' }) => Promise<{ name: string; path: string }[]>;

    getComments?: () => Promise<IDocComment[]>;
    replyToComments?: (replies: IDocCommentReplyItem[]) => Promise<IDocCommentReplyResult[]>;
    deleteComments?: (ids?: string[]) => Promise<void>;

    /**
     * 当前文档的基础信息。host 拿不到时返回 null（如 web 端、本地未保存文件）。
     * id：平台内稳定标识（OnlyOffice docid / WPS FullName / Office document.url）。
     * name：文件名快照，仅用于展示（文档可能被重命名，不保证实时同步）。
     */
    getDocInfo?: () => Promise<{ id: string; name: string } | null>;
}


export interface IChapterItem {
    type?: 'cover' | 'overview' | 'page' | 'end',
    title: string;
    subtitle?: string;
    text?: string;
    image?: {
        src: string;
        width?: number;
        height?: number;
    };
}

export interface PublicationInfo {
    summary: string;  // 简介
    authors?: PublicationAuthor[];  // 作者数组
    resources?: Resource[];  // 相关资源数组
    publicationYear?: number;  // 出版年份
    journalName?: string;  // 期刊名称
    volume?: string;  // 卷号
    pages?: string;  // 页码
    doi?: string;  // DOI（数字对象标识符）
    // 可以根据需要添加其他属性
}


export interface Resource {
    title: string;
    file_format: string;
    link: string;
}

export interface Author {
    lastName: string;
    initials: string;
}

export interface PublicationAuthor {
    name: string;
    link: string;
    serpapi_scholar_link: string;
    author_id: string;
}

export interface Journal {
    name?: string;
    volume?: string;
    pages?: string;
}

export interface Footnote {
    authors: Author[];
    year: number;
    title: string;
    url: string;
    journal?: Journal;
}

export interface IOOXMLReadOptions {
    view_range?: [number, number] | null;
    include_line_numbers?: boolean;
    return_metadata?: boolean;
    around_keyword?: string | null;
    context_lines?: number;
}

export interface IOOXMLMetadata {
    total_lines: number;
    total_chars: number;
    viewed_range: [number, number];
    is_partial: boolean;
    estimated_tokens: number;
    next_range_suggestion?: [number, number];
    located_by_keyword?: string;
}

export interface IOOXMLReadResponse {
    success: boolean;
    content?: string;
    metadata?: IOOXMLMetadata;
    error?: string;
}

export interface IOOXMLReplaceOptions {
    old_str: string;
    new_str: string;
    expected_count?: number | null;
    view_range?: [number, number] | null;
    include_line_numbers?: boolean;
    return_metadata?: boolean;
}

export interface IOOXMLDiff {
    old: string;
    new: string;
    old_full_length: number;
    new_full_length: number;
}

export interface IOOXMLReplaceResponse {
    success: boolean;
    message?: string;
    diff?: IOOXMLDiff;
    old_length?: number;
    new_length?: number;
    chars_changed?: number;
    error?: string;
    suggestion?: string;
    details?: string;
    occurrences?: number;
}

export interface IDocMapOptions {
    sample_interval?: number;
    keywords?: string[];
}

export interface IKeywordLocation {
    line_number: number;
    context: string;
    suggested_range: [number, number];
}

export interface IDocumentStructure {
    headings: Array<{
        level: number;
        text: string;
        line_number: number;
        suggested_range: [number, number];
    }>;
    tables: Array<{
        start_line: number;
        preview: string;
    }>;
    sections: Array<{
        line_number: number;
    }>;
}

export interface IDocMapResponse {
    success: boolean;
    stats?: {
        total_lines: number;
        total_chars: number;
        estimated_tokens: number;
    };
    samples?: Array<{
        line_number: number;
        preview: string;
        xml_preview: string;
    }>;
    keyword_locations?: Record<string, IKeywordLocation[]>;
    structure?: IDocumentStructure;
    usage_hint?: string;
    error?: string;
}
