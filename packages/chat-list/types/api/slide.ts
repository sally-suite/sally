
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
    insertText: (value: string, options?: { type: 'svg' }) => Promise<void>;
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
    get_slides_overview: () => Promise<{ slides: SlideInfo[] }>;
    get_slide_detail: (slideId: string) => Promise<SlideInfo>;
    get_selection: () => Promise<{ slides: string[], shapes: string[] }>;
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
    update_shape: (shapeId: string, params: Partial<ShapeParams>) => Promise<ShapeInfo>;
    delete_shape: (shapeId: string) => Promise<{ success: boolean }>;
    set_text: (shapeId: string, text: string) => Promise<ShapeInfo>;
    set_text_style: (shapeId: string, params: {
        paragraphIndex?: number;
        runIndex?: number;
        font?: {
            name?: string;
            size?: number;
            bold?: boolean;
            italic?: boolean;
            color?: string;
        };
        alignment?: "left" | "center" | "right" | "justify";
    }) => Promise<ShapeInfo>;
    find_replace_text: (params: {
        find: string;
        replace: string;
        slideIds?: string[];
        matchCase?: boolean;
    }) => Promise<{ replacedCount: number }>;
    set_shape_style: (shapeId: string, params: ShapeStyle) => Promise<ShapeInfo>;
    set_shape_geometry: (shapeId: string, params: {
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
    add_table: (slideId: string, params: {
        rows: number;
        cols: number;
        data?: string[][];
        left: number;
        top: number;
        width: number;
        height: number;
    }) => Promise<ShapeInfo>;
    apply_theme: (params: {
        slideIds?: string[];
        primaryColor?: string;
        fontFamily?: string;
    }) => Promise<{ affected: number }>;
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
    title?: string;
    shapes?: ShapeInfo[];
}

export interface ShapeInfo {
    shapeId: string;
    type: string;
    left: number;
    top: number;
    width: number;
    height: number;
    text?: string;
}

export interface ShapeStyle {
    fillColor?: string;
    fillType?: "solid" | "none" | "transparent";
    borderColor?: string;
    borderWidth?: number;
    borderStyle?: "solid" | "dashed" | "none";
    shadow?: boolean;
    opacity?: number;
}

export interface ShapeParams {
    left?: number;
    top?: number;
    width?: number;
    height?: number;
    rotation?: number;
    text?: string;
    style?: ShapeStyle;
}
