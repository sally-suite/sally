
export interface IChatWithPromptOptions {
    prompt: string;
    temperature: number;
}

// 'bubble','radar', 'scatter', 'doughnut','bar3d',
export const ChartTypes = ['bar', 'line', 'pie', 'area', 'scatter'];

export interface Outline {
    title: string;
    description: string;
    type: "list" | "table" | "chart" | 'cover' | 'catalog';
}

export interface ISlideItem {
    type?: 'cover' | 'catalog' | 'overview' | 'slide' | 'section' | 'end' | 'list' | 'table' | 'chart',
    background?: {
        color?: string;
        image?: {
            src: string;
            width?: number;
            height?: number;
        }
    };
    title: string;
    subtitle?: string;
    text?: string;
    list?: { title: string, description: string }[];
    image?: {
        src: string;
        width?: number | string;
        height?: number | string;
    }[];
    table?: string[][];
    data?: { chart_type?: string, name: string, labels: string[], values: number[] }[];
    notes?: string;
    outline?: Outline;
}

export interface ISlideService {
    insertTable: (value: string[][], options: ITableOption) => Promise<void>;
    insertText: (value: string, options?: { type: 'svg'|"html"|"text" }) => Promise<void>;
    insertImage: (base64: string, width?: number, height?: number, altTitle?: string, altDescription?: string) => Promise<void>;
    getSelectedText: () => Promise<string>;
    getDocumentContent: () => Promise<string>;
    registSelectEvent?: (callback: (text: string) => void) => () => void;
    showSidePanel: (name: string, type: string) => Promise<void>;
    getSelectedImageInfo: () => Promise<{ title: string, description: string, src: string }>;
    generateSlide: (items: Slide[]) => Promise<void>;
    generatePresentation: (presentation: Presentation) => Promise<void>;
    createPage: (title: string, text: string, list?: string[], image?: { src: string, width?: number, height?: number }, notes?: string) => Promise<void>;
    createCover: (title: string, subTitle: string,) => Promise<void>;
    createEnd: (title: string, content: string,) => Promise<void>;
    deselect: () => void;
    getSlidesText: (id?: string) => Promise<{ id: string, texts: string[] }[]>;
    getSlides: (isSelected: boolean) => Promise<{ id: string }[]>;
    setSpeakerNote: (id: string, content: string) => Promise<void>;
    getSelectedSlides: () => Promise<{ id: string, num: number, texts: string[] }[]>;
    insertSlidesFromBase64?: (bae64: string) => Promise<void>;
    runScript: (script: string) => Promise<void>;
    translateDocByGoogle?: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet') => Promise<string>;
    translateDocByGpt?: (sourceLanguage: string, targetLanguage: string, mode?: 'overwrite' | 'new-sheet', style?: string) => Promise<string>;
    chatWithPrompt?: (messages: any[], options: IChatWithPromptOptions) => Promise<string>;

    /**
     * Basic document metadata; null when the host cannot provide it.
     * id: stable platform id; name: filename snapshot for display only.
     */
    getDocInfo?: () => Promise<{ id: string; name: string } | null>;
    get_slides_overview: () => Promise<{ slides: SlideInfo[] }>;
    get_slide_detail: (slideId: string) => Promise<SlideInfo>;
    get_selection: () => Promise<{ slides: string[], shapes: string[], width?: string, height?: string }>;
    add_slide: (params: {
        afterSlideId?: string;
        layoutName?: string;
        duplicateFromId?: string;
    }) => Promise<{ slideId: string, num: number }>;
    delete_slide: (slideId: string) => Promise<{ success: boolean }>;
    reorder_slides: (slideIds: string[]) => Promise<{ order: string[] }>;
    add_shape: (slideId: string, params: {
        type: "textbox" | "rectangle" | "ellipse" | "line" | "image";
        left: number;
        top: number;
        width: number;
        height: number;
        text?: string;
        style?: ShapeStyle;
    }) => Promise<ShapeInfo>;
    update_shape: (slideId: string, shapeId: string, params: Partial<ShapeParams>) => Promise<ShapeInfo>;
    delete_shape: (slideId: string, shapeId: string) => Promise<{ success: boolean }>;
    set_text: (slideId: string, shapeId: string, text: string, style?: TextStyleParams) => Promise<ShapeInfo>;
    set_text_style: (slideId: string, shapeId: string, params: TextStyleParams) => Promise<ShapeInfo>;
    find_replace_text: (params: {
        find: string;
        replace: string;
        slideIds?: string[];
        matchCase?: boolean;
    }) => Promise<{ replacedCount: number }>;
    set_shape_style: (slideId: string, shapeId: string, params: ShapeStyle) => Promise<ShapeInfo>;
    set_shape_geometry: (slideId: string, shapeId: string, params: {
        left?: number;
        top?: number;
        width?: number;
        height?: number;
        rotation?: number;
    }) => Promise<ShapeInfo>;
    set_slide_background: (slideId: string, params: {
        type: "color" | "image" | "none";
        color?: string;
        imageBase64?: string;
    }) => Promise<{ slideId: string }>;
    insert_image: (slideId: string, params: {
        base64?: string;
        url?: string;
        left: number;
        top: number;
        width: number;
        height: number;
        altText?: string;
    }) => Promise<ShapeInfo>;
    add_table: (slideId: string, params: FriendlyTableOptions) => Promise<ShapeInfo>;
    update_table: (slideId: string, shapeId: string, options: FriendlyTableUpdateOptions) => Promise<ShapeInfo>;
    get_table_style: (slideId: string, shapeId: string) => Promise<{ tableBackground?: string; rowCount: number; colCount: number; cells: Record<string, CellStyle> }>;
    apply_theme: (params: {
        slideIds?: string[];
        primaryColor?: string;
        fontFamily?: string;
    }) => Promise<{ affected: number }>;
    clear_slide: (slideId: string) => Promise<{ success: boolean }>;
}


type LayoutType = "TITLE_AND_CONTENT" | string;

interface Background {
    color: string; // background color
    image?: string; // optional background image URL
}

export interface TextOption {
    fontSize?: number;
    color?: string;
    fontFamily?: string;
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    bullet?: boolean; // text shapes only
    lineSpacing?: number; // text shapes only
    align?: "left" | "center" | "right"; // text shapes only
    valign?: "top" | "middle" | "bottom"; // text shapes only
    spaceAfter?: number; // text shapes only
    spaceBefore?: number; // text shapes only
    fill?: FillProps;
    margin?: number | [number, number, number, number];
    /**
     * 0-1
     */
    rectRadius?: number;
}

export interface Position {
    x: number; // inches
    y: number; // inches
}

export interface Size {
    width: number; // inches
    height: number; // inches
}

export interface TextBlock {
    type?: "paragraph" | "heading";
    text: string;
    style: TextOption;
}

export interface FillProps {
    color?: string
    /**
     * Transparency (percent)
     * - MS-PPT > Format Shape > Fill & Line > Fill > Transparency
     * - range: 0-100
     * @default 0
     */
    transparency?: number
    /**
     * Fill type
     * @default 'solid'
     */
    type?: 'none' | 'solid'

    /**
     * Transparency (percent)
     * @deprecated v3.3.0 - use `transparency`
     */
    alpha?: number
}

export interface ITableCell {
    text: string,
    options: ICellOption

}
export interface ICellOption extends TextOption {
    align: "left" | 'center' | 'right',
    fontFace: string,
    border?: IBorderOption[]
}

export interface ITableOption {
    fontFace: string,
    border?: IBorderOption | IBorderOption[]
}

export interface IBorderOption {
    type: 'solid' | 'dashed' | 'none',
    color: string,
    pt: number
}


export interface SlideElement {
    id?: string;
    placeholder?: string;
    type: "title" | "text" | "image" | "chart" | 'shape' | 'table';
    shapeName?: any;
    content?: string | TextBlock[];
    style?: TextOption;
    position: Position;
    size: Size;
    src?: string; // image elements only
    chartType?: string; // chart elements only
    chartImage?: string; // chart elements only
    table?: {
        rows?: ITableCell[][]; // table elements only
        options?: ITableOption; // table elements only
    }
    data?: { name: string, labels: string[]; values: number[] }[]; // chart elements only
}

export interface Slide {
    id: string;
    type?: string;
    layout: LayoutType;
    background: Background;
    elements: SlideElement[];
    notes?: string;
}

export interface Theme {
    images?: {
        crop?: boolean
    }
    colors: {
        primary: string;
        background: string;
        title: string;
        body: string;
        highlight: string;
        complementary: string;
    };
    fonts: {
        title: string;
        body: string;
    };
}

export interface Metadata {
    title: string;
    subject: string;
    author: string;
    company: string;
}

export interface Presentation {
    slides: Slide[];
    theme?: Theme;
    metadata?: Metadata;
}

export interface SlideInfo {
    slideId: string;
    num: number;
    // title?: string;
    shapes?: ShapeInfo[];
    texts?: string[];
    selected?: boolean;
    width?: string;
    height?: string;
}

export interface ShapeInfo {
    shapeId: string;
    type: string;
    left: number;
    top: number;
    width: number;
    height: number;
    text?: string;
    table?: string[][];
    style?: ShapeStyle;
}

export interface ShapeStyle {
    fillColor?: string;
    fillType?: "solid" | "none" | "transparent";
    borderColor?: string;
    borderWidth?: number;
    borderStyle?: "solid" | "dash" | "none";
    shadow?: boolean;
    opacity?: number;
    align?: "left" | "center" | "right" | 'justify';
    font?: {
        name?: string;
        color?: string;
        size?: number;
        bold?: boolean;
        italic?: boolean;
        underline?: boolean;
    };
}

export interface ShapeParams {
    type: "textbox" | "rectangle" | "ellipse" | "line" | "image" | 'roundRectangle';
    left?: number;
    top?: number;
    width?: number;
    height?: number;
    text?: string;
    style?: ShapeStyle;
}

export interface TextStyleParams {
    paragraphIndex?: number;
    runIndex?: number;
    font?: {
        name?: string;
        size?: number;
        bold?: boolean;
        italic?: boolean;
        color?: string;
        underline?: boolean;
    };
    align?: "left" | "center" | "right" | "justify";
}

export interface ColumnConfig {
    width?: number                   // pt; equal split when omitted
    align?: "left" | "center" | "right"
}

export interface RowConfig {
    height?: number                  // pt; equal split when omitted
}

export interface MergeArea {
    row: number                     // start row (0-based)
    col: number                     // start column (0-based)
    rowSpan: number                 // row span
    colSpan: number                 // column span
}

export interface CellStyle {
    bold?: boolean
    italic?: boolean
    fontSize?: number               // pt
    fontName?: string
    color?: string                  // hex, e.g. "#FF0000"
    background?: string            // hex
    align?: "left" | "center" | "right"
    valign?: "top" | "middle" | "bottom"
    border?: BorderShorthand        // see below
    padding?: number | [number, number] | [number, number, number, number]
}

/** Border shorthand: width(pt) style color, like CSS border */
export type BorderShorthand = string     // e.g. "1 solid #CCCCCC"

export interface FriendlyTableOptions {

    /** Table data: 2D string array; first row is treated as header */
    data: string[][]

    /** Table position/size; centered and auto-sized when omitted */
    layout?: {
        left?: number     // from left margin, pt
        top?: number      // from top margin, pt
        width?: number    // total table width, pt
        height?: number   // total table height, pt
    }

    /** Built-in theme name, maps to TableStyle */
    theme?: "default" | "light" | "medium" | "dark"
    | "accent1" | "accent2" | "accent3"
    | "noStyle" | "grid"

    /** Treat first row as header (default true): bold + background */
    hasHeader?: boolean

    /** Column configs: length must match column count; use null to skip an index */
    columns?: ColumnConfig[]

    /** Row configs: length must match row count */
    rows?: RowConfig[]

    /** Merged cell regions */
    merges?: MergeArea[]

    /** Per-cell style overrides; keys "row,col" (0-based) */
    cells?: Record<`${number},${number}`, CellStyle>

    /** Default cell style (lowest priority) */
    cellStyle?: CellStyle
}


export interface FriendlyTableUpdateOptions {
    /** Update cell text; keys "row,col" (0-based) */
    cells?: Record<`${number},${number}`, CellStyle & { text?: string }>

    /** Apply one style to all cells (does not clear styles on untouched cells) */
    cellStyle?: CellStyle

    /** Update table layout/size; only pass fields to change */
    layout?: {
        left?: number
        top?: number
        width?: number
        height?: number
    }

    /** Column configs: width/align; may be shorter than column count (see ColumnConfig) */
    columns?: ColumnConfig[]

    /** Replace all data (same row/column count as existing table) */
    data?: string[][]
}