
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
     * 当前文档的基础信息。host 拿不到时返回 null。
     * id：平台内稳定标识；name：文件名快照，仅用于展示。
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
    color: string; // 背景颜色
    image?: string; // 背景图片URL（可选）
}

export interface TextOption {
    fontSize?: number;
    color?: string;
    fontFamily?: string;
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    bullet?: boolean; // 仅适用于文本类型
    lineSpacing?: number; // 仅适用于文本类型
    align?: "left" | "center" | "right"; // 仅适用于文本类型
    valign?: "top" | "middle" | "bottom"; // 仅适用于文本类型
    spaceAfter?: number; // 仅适用于文本类型
    spaceBefore?: number; // 仅适用于文本类型
    fill?: FillProps;
    margin?: number | [number, number, number, number];
    /**
     * 0-1
     */
    rectRadius?: number;
}

export interface Position {
    x: number; // 英寸
    y: number; // 英寸
}

export interface Size {
    width: number; // 英寸
    height: number; // 英寸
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
    src?: string; // 仅适用于图片类型
    chartType?: string; // 仅适用于图表类型
    chartImage?: string; // 仅适用于图表类型
    table?: {
        rows?: ITableCell[][]; // 仅适用于表格类型
        options?: ITableOption; // 仅适用于表格类型
    }
    data?: { name: string, labels: string[]; values: number[] }[]; // 仅适用于图表类型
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
    width?: number                   // pt，省略则均分
    align?: "left" | "center" | "right"
}

export interface RowConfig {
    height?: number                  // pt，省略则均分
}

export interface MergeArea {
    row: number                     // 起始行（0-based）
    col: number                     // 起始列（0-based）
    rowSpan: number                 // 合并行数
    colSpan: number                 // 合并列数
}

export interface CellStyle {
    bold?: boolean
    italic?: boolean
    fontSize?: number               // pt
    fontName?: string
    color?: string                  // hex，如 "#FF0000"
    background?: string            // hex
    align?: "left" | "center" | "right"
    valign?: "top" | "middle" | "bottom"
    border?: BorderShorthand        // 见下
    padding?: number | [number, number] | [number, number, number, number]
}

/** 边框速记：宽度(pt) 样式 颜色，类似 CSS border */
export type BorderShorthand = string     // e.g. "1 solid #CCCCCC"

export interface FriendlyTableOptions {

    /** 表格数据：二维字符串数组，第一行自动作为表头 */
    data: string[][]

    /** 表格位置与尺寸，省略时居中并自适应 */
    layout?: {
        left?: number     // 距左边距，pt
        top?: number      // 距上边距，pt
        width?: number    // 表格总宽度，pt
        height?: number   // 表格总高度，pt
    }

    /** 内置主题名称，直接映射到 TableStyle */
    theme?: "default" | "light" | "medium" | "dark"
    | "accent1" | "accent2" | "accent3"
    | "noStyle" | "grid"

    /** 是否将第一行视为表头（默认 true），加粗+背景色 */
    hasHeader?: boolean

    /** 列配置：长度须等于列数，可按索引跳过（用 null） */
    columns?: ColumnConfig[]

    /** 行配置：长度须等于行数 */
    rows?: RowConfig[]

    /** 合并区域 */
    merges?: MergeArea[]

    /** 单元格级别样式覆盖，键为 "row,col"（0-based） */
    cells?: Record<`${number},${number}`, CellStyle>

    /** 全局单元格样式（最低优先级） */
    cellStyle?: CellStyle
}


export interface FriendlyTableUpdateOptions {
    /** 更新部分或全部单元格的文本值，键为 "row,col"（0-based） */
    cells?: Record<`${number},${number}`, CellStyle & { text?: string }>

    /** 更新所有单元格的统一样式（不会清除未提及的格子的原有样式） */
    cellStyle?: CellStyle

    /** 更新表格位置/尺寸，仅提供需要修改的字段 */
    layout?: {
        left?: number
        top?: number
        width?: number
        height?: number
    }

    /** 列配置：可修改列宽/对齐，长度可少于列数（不足的列不动），见 ColumnConfig */
    columns?: ColumnConfig[]

    /** 替换全部数据（行列数必须与原表格一致） */
    data?: string[][]
}