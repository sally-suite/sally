import { TableStyle } from './table-styles'
export interface WordStyleConfig {
    headings?: {
        h1: HeadingStyle
        h2: HeadingStyle
        h3: HeadingStyle
        h4: HeadingStyle
        h5: HeadingStyle
        h6: HeadingStyle
    }
    paragraph?: ParagraphStyle
    numbering?: {
        scheme: string
        config?: NumberingConfig
    }
    page?: PageConfig
    table?: {
        theme: string,
        config?: TableStyle
    }
}

export interface HeadingStyle {
    fontSize: string // Changed to string to support both Chinese and pt values
    fontFamily: string
    bold: boolean
    alignment: "start" | "center" | "end" | "both"
    spaceBefore: number
    spaceAfter: number
    lineSpacing: number
    underline?: boolean
    underlineType?: string
    italic?: boolean
    strike?: boolean
}

export interface ParagraphStyle {
    fontSize: number
    fontFamily: string
    color?: string
    alignment: "start" | "center" | "end" | "both"
    spaceBefore: number
    spaceAfter: number
    lineSpacing: number
    firstLineIndent: number
    bold?: boolean
    italic?: boolean
    underline?: boolean
    underlineType?: string
    direction?: "ltr" | "rtl"
    strike?: boolean
}

export interface NumberingConfig {
    h1: NumberingStyle
    h2: NumberingStyle
    h3: NumberingStyle
    h4: NumberingStyle
    h5: NumberingStyle
    h6: NumberingStyle
}

export interface NumberingStyle {
    enabled: boolean
    format: "decimal" | "lowerLetter" | "upperLetter" | "lowerRoman" | "upperRoman" | "chinese"
    prefix: string
    suffix: string
    standalone?: boolean
    inheritLevels?: number
}

export interface PageConfig {
    width: number
    height: number
    marginTop: number
    marginBottom: number
    marginLeft: number
    marginRight: number
    marginHeader?: number
    marginFooter?: number
}

export type NumberingScheme = "chinese-standard" | "decimal-nested" | "decimal-dot" | "roman-letter" | "none" | "custom" | string;

export interface NumberingPreset {
    lang: string,
    name: string
    description: string
    scheme: string
    config: NumberingConfig
    preview: { level: string; example: string }[]
}

