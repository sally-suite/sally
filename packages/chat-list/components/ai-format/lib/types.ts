// 定义元素类型
export type ElementType = "title" | "H1" | "H2" | "H3" | "H4" | "paragraph" | "image" | 'list'

// 更新TextElementStyle接口，将fontSize的注释改为pt单位
export interface TextElementStyle {
  fontSize: number // 字号，单位为pt
  lineHeight: number
  fontFamily: string
  spacingBefore: number // 段前间距，单位为pt
  spacingAfter: number // 段后间距，单位为pt
  textIndent?: number // 首行缩进，
  textIndentUnit?: "char" | "pt" // 首行缩进单位，默认为pt
  color?: string
  fontWeight?: string
  textAlignment?: "left" | "center" | "right"
}

export interface ListElementStyle extends TextElementStyle {
  leftIndent?: number,
  levelFormat: {
    [x: number]: {
      numberFormat: {
        format: string,
        suffix: string
      }
    } | {
      bulletFormat: string
    }
  }
}

// 定义图片元素样式
export interface ImageElementStyle {
  alignment: "left" | "center" | "right"
  width?: number
  height?: number
  caption?: boolean
}

// 定义预设配置
export interface PresetConfig {
  id: string
  name: string
  description: string
  elements: {
    title: TextElementStyle
    H1: TextElementStyle
    H2: TextElementStyle
    H3: TextElementStyle
    H4: TextElementStyle
    paragraph: TextElementStyle
    image: ImageElementStyle,
    list: ListElementStyle,
    table: TextElementStyle,
  }
}

// 定义应用配置的参数
export interface ApplyConfigParams {
  presetId: string
  documentData: any
}

export interface Heading {
  level: number;
  text: string;
  index: number;
}

export interface DocumentData {
  title: string;
  headings: Heading[];
  paragraphCount: number;
}
