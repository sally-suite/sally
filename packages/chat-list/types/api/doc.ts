import { WordStyleConfig } from "../word-style";
import { ITableOption } from "./sheet";
import { TableStyle as BuiltinTableStyle } from "../table-styles";

export interface IChatWithPromptOptions {
    prompt: string;
    temperature: number;
}

export interface IInsertTextOption {
    // Plain text
    text?: string;
    type?: 'text' | 'html' | 'title' | 'paragraph' | 'markdown' | 'ooxml' | 'svg';
    position?: 'End' | 'After' | 'Replace';
    style?: WordStyleConfig
    /**
     * Optional anchor (§N / @… / Tn / §0). Inserts at caret when omitted.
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

// Paragraph style (body text)
export interface ParagraphStyle extends BaseStyle {
    skipTables?: boolean;
    skipLists?: boolean;
    firstLineIndent: number;
    firstLineIndentUnit?: 'characters' | 'points';
}

// Table style (no first-line indent)
export interface TableStyle extends BaseStyle {
    // Tables do not use first-line indent
}


// List numbering formats
export type ListNumberFormat =
    | 'arabic'          // 1, 2, 3...
    | 'upperRoman'      // I, II, III...
    | 'lowerRoman'      // i, ii, iii...
    | 'upperLetter'     // A, B, C...
    | 'lowerLetter'     // a, b, c...

// Bullet formats
export type ListBulletFormat =
    | 'bullet'          // filled bullet •
    | 'none'            // none
    | 'square'          // square ■
    | 'diamond'         // diamond ♦
    | 'arrow'           // arrow →
    | 'checkmark'       // checkmark ✓

// List kind
export type ListType = 'numbered' | 'bulleted';

type CustomNumberFormat = {
    format: ListNumberFormat;
    prefix?: string;
    suffix?: string;
    // template?: string;
}

// List style (uses left indent)
interface ListStyle extends BaseStyle {
    leftIndent?: number;
    leftIndentUnit?: 'characters' | 'points';
    listType?: ListType;                    // numbered vs bulleted
    numberFormat?: ListNumberFormat | CustomNumberFormat;        // numbering format (numbered lists)
    bulletFormat?: ListBulletFormat;        // bullet format (bulleted lists)
    startNumber?: number;                   // start index (numbered lists)
    levelFormat?: {                         // multi-level list formats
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
    fontSize?: number;   // pt
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    color?: string;   // '#RRGGBB'
    alignment?: AlignValue;
    spaceBefore?: number;   // pt
    spaceAfter?: number;   // pt
    lineSpacing?: number;   // multiplier, e.g. 1.5
    firstLineIndent?: number;   // pt; positive = first-line indent, negative = hanging
    leftIndent?: number;   // pt
    rightIndent?: number;   // pt
    keepWithNext?: boolean;
    pageBreakBefore?: boolean;
}

export interface IApplyStyleCommand {
    action: 'apply_style';
    anchor: string;
    /**
     * Apply a Word built-in style baseline first (optional).
     * When omitted, only patch props and keep the paragraph's current style.
     */
    role?: ParagraphRole;
    /**
     * Fine-grained property overrides (optional; independent of role)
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
        lineSpacing: number, // line spacing; unit from lineSpacingUnit
        lineSpacingUnit?: 'lines' | 'points', // default points
        fontFamily: string,
        spacingBefore: number, // space before paragraph
        spacingAfter: number, // space after paragraph
        spacingUnit?: 'lines' | 'points', // spacing unit, default points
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
     * Extract Word images into the virtual file system.
     * - scope 'selection' (default): inline images in the current selection
     * - scope 'anchor': inline images in anchor paragraph §N (requires anchor)
     * - scope 'all': all media images in the document
     */
    extractImages?: (options?: { anchor?: string; scope?: 'selection' | 'anchor' | 'all' }) => Promise<{ name: string; path: string }[]>;

    getComments?: () => Promise<IDocComment[]>;
    replyToComments?: (replies: IDocCommentReplyItem[]) => Promise<IDocCommentReplyResult[]>;
    deleteComments?: (ids?: string[]) => Promise<void>;

    /**
     * Basic document metadata; null when unavailable (web, unsaved local file, etc.).
     * id: stable platform id (OnlyOffice docid / WPS FullName / Office document.url).
     * name: filename snapshot for display (may be stale after rename).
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
    summary: string;  // abstract
    authors?: PublicationAuthor[];
    resources?: Resource[];
    publicationYear?: number;
    journalName?: string;
    volume?: string;
    pages?: string;
    doi?: string;
    // extend as needed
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
