import { useTranslation, getI18n } from "react-i18next"

// 字体选项接口
export interface FontOption {
  value: string
  label: string
  family: string
}

// 字号选项接口
export interface FontSizeOption {
  value: number
  label: string
  description?: string
}

// 中文字号映射
export const chineseFontSizes: FontSizeOption[] = [
  { value: 42, label: "初号", description: "42pt" },
  { value: 36, label: "小初", description: "36pt" },
  { value: 26, label: "一号", description: "26pt" },
  { value: 24, label: "小一", description: "24pt" },
  { value: 22, label: "二号", description: "22pt" },
  { value: 18, label: "小二", description: "18pt" },
  { value: 16, label: "三号", description: "16pt" },
  { value: 15, label: "小三", description: "15pt" },
  { value: 14, label: "四号", description: "14pt" },
  { value: 12, label: "小四", description: "12pt" },
  { value: 10.5, label: "五号", description: "10.5pt" },
  { value: 9, label: "小五", description: "9pt" },
  { value: 7.5, label: "六号", description: "7.5pt" },
  { value: 6.5, label: "小六", description: "6.5pt" },
  { value: 5.5, label: "七号", description: "5.5pt" },
]

// 英文字号映射
export const englishFontSizes: FontSizeOption[] = [
  { value: 72, label: "72pt" },
  { value: 60, label: "60pt" },
  { value: 48, label: "48pt" },
  { value: 36, label: "36pt" },
  { value: 32, label: "32pt" },
  { value: 28, label: "28pt" },
  { value: 24, label: "24pt" },
  { value: 22, label: "22pt" },
  { value: 20, label: "20pt" },
  { value: 18, label: "18pt" },
  { value: 16, label: "16pt" },
  { value: 14, label: "14pt" },
  { value: 12, label: "12pt" },
  { value: 11, label: "11pt" },
  { value: 10, label: "10pt" },
  { value: 9, label: "9pt" },
  { value: 8, label: "8pt" },
]

// 中文字体选项
export const chineseFonts: FontOption[] = [
  { value: "SimSun", label: "宋体", family: "SimSun, serif" },
  { value: "SimHei", label: "黑体", family: "SimHei, sans-serif" },
  { value: "Microsoft YaHei", label: "微软雅黑", family: "Microsoft YaHei, sans-serif" },
  { value: "KaiTi", label: "楷体", family: "KaiTi, serif" },
  { value: "FangSong", label: "仿宋", family: "FangSong, serif" },
  { value: "LiSu", label: "隶书", family: "LiSu, serif" },
  { value: "YouYuan", label: "幼圆", family: "YouYuan, sans-serif" },
  { value: "STSong", label: "华文宋体", family: "STSong, serif" },
  { value: "STHeiti", label: "华文黑体", family: "STHeiti, sans-serif" },
  { value: "STKaiti", label: "华文楷体", family: "STKaiti, serif" },
  { value: "STFangsong", label: "华文仿宋", family: "STFangsong, serif" },
]

// 英文字体选项
export const englishFonts: FontOption[] = [
  { value: "Times New Roman", label: "Times New Roman", family: "Times New Roman, serif" },
  { value: "Arial", label: "Arial", family: "Arial, sans-serif" },
  { value: "Helvetica", label: "Helvetica", family: "Helvetica, sans-serif" },
  { value: "Calibri", label: "Calibri", family: "Calibri, sans-serif" },
  { value: "Georgia", label: "Georgia", family: "Georgia, serif" },
  { value: "Verdana", label: "Verdana", family: "Verdana, sans-serif" },
  { value: "Tahoma", label: "Tahoma", family: "Tahoma, sans-serif" },
  { value: "Trebuchet MS", label: "Trebuchet MS", family: "Trebuchet MS, sans-serif" },
  { value: "Palatino", label: "Palatino", family: "Palatino, serif" },
  { value: "Garamond", label: "Garamond", family: "Garamond, serif" },
]

// 日文字体选项
export const japaneseFonts: FontOption[] = [
  { value: "MS Mincho", label: "MS 明朝", family: "MS Mincho, serif" },
  { value: "MS Gothic", label: "MS ゴシック", family: "MS Gothic, sans-serif" },
  { value: "Meiryo", label: "メイリオ", family: "Meiryo, sans-serif" },
  { value: "Yu Mincho", label: "游明朝", family: "Yu Mincho, serif" },
  { value: "Yu Gothic", label: "游ゴシック", family: "Yu Gothic, sans-serif" },
  { value: "Hiragino Mincho Pro", label: "ヒラギノ明朝 Pro", family: "Hiragino Mincho Pro, serif" },
  { value: "Hiragino Kaku Gothic Pro", label: "ヒラギノ角ゴ Pro", family: "Hiragino Kaku Gothic Pro, sans-serif" },
]

// 韩文字体选项
export const koreanFonts: FontOption[] = [
  { value: "Malgun Gothic", label: "맑은 고딕", family: "Malgun Gothic, sans-serif" },
  { value: "Batang", label: "바탕", family: "Batang, serif" },
  { value: "Dotum", label: "돋움", family: "Dotum, sans-serif" },
  { value: "Gulim", label: "굴림", family: "Gulim, sans-serif" },
  { value: "Gungsuh", label: "궁서", family: "Gungsuh, serif" },
  { value: "Nanum Gothic", label: "나눔고딕", family: "Nanum Gothic, sans-serif" },
  { value: "Nanum Myeongjo", label: "나눔명조", family: "Nanum Myeongjo, serif" },
]

// Hook for getting localized font options
export function useLocalizedFonts(): FontOption[] {
  const { i18n } = useTranslation()
  const currentLanguage = i18n.resolvedLanguage || "en"

  switch (currentLanguage) {
    case "zh":
    case "zh-CN":
    case "zh-TW":
      return chineseFonts
    case "ja":
      return japaneseFonts
    case "ko":
      return koreanFonts
    case "en":
    default:
      return englishFonts
  }
}

// Hook for getting localized font size options
export function useLocalizedFontSizes(): FontSizeOption[] {
  const { i18n } = useTranslation()
  const currentLanguage = i18n.resolvedLanguage || "en"

  switch (currentLanguage) {
    case "zh":
    case "zh-CN":
    case "zh-TW":
      return chineseFontSizes
    case "en":
    case "ja":
    case "ko":
    default:
      return englishFontSizes
  }
}

export function getIndentSetting(): { unit: "char" | "pt"; value: number } {
  const i18n = getI18n()
  const currentLanguage = i18n.resolvedLanguage || "en"

  switch (currentLanguage) {
    case "zh":
    case "zh-CN":
    case "zh-TW":
    case "ja":
    case "ko":
      return { unit: "char", value: 2 } // 中文、日文、韩文：2 字符
    case "ru":
    case "fr":
    case "de":
    case "es":
    case "it":
    case "pt":
    case "en":
    default:
      return { unit: "pt", value: 14 } // 西文默认 14pt 缩进
  }
}
