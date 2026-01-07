import { useTranslation } from "react-i18next"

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
  { value: 26, label: "26pt" },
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

export const traditionalChineseFonts: FontOption[] = [
  { value: "DFKai-SB", label: "標楷體", family: "DFKai-SB, serif" },
  { value: "MingLiU", label: "新細明體", family: "MingLiU, serif" },
  { value: "PMingLiU", label: "細明體", family: "PMingLiU, serif" },
  { value: "Microsoft JhengHei", label: "微軟正黑體", family: "Microsoft JhengHei, sans-serif" },
  { value: "MingLiU_HKSCS", label: "新細明體_HKSCS", family: "MingLiU_HKSCS, serif" },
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

// 俄语字体选项
export const russianFonts: FontOption[] = [
  { value: "Times New Roman", label: "Times New Roman", family: "Times New Roman, serif" },
  { value: "Arial", label: "Arial", family: "Arial, sans-serif" },
  { value: "Calibri", label: "Calibri", family: "Calibri, sans-serif" },
  { value: "Verdana", label: "Verdana", family: "Verdana, sans-serif" },
  { value: "Tahoma", label: "Tahoma", family: "Tahoma, sans-serif" },
  { value: "Georgia", label: "Georgia", family: "Georgia, serif" },
  { value: "Book Antiqua", label: "Book Antiqua", family: "Book Antiqua, serif" },
  { value: "PT Serif", label: "PT Serif", family: "PT Serif, serif" },
  { value: "PT Sans", label: "PT Sans", family: "PT Sans, sans-serif" },
  { value: "Open Sans", label: "Open Sans", family: "Open Sans, sans-serif" },
]

// 阿拉伯语字体选项
export const arabicFonts: FontOption[] = [
  { value: "Tahoma", label: "Tahoma", family: "Tahoma, sans-serif" },
  { value: "Arial", label: "Arial", family: "Arial, sans-serif" },
  { value: "Times New Roman", label: "Times New Roman", family: "Times New Roman, serif" },
  { value: "Simplified Arabic", label: "Simplified Arabic", family: "Simplified Arabic, sans-serif" },
  { value: "Traditional Arabic", label: "Traditional Arabic", family: "Traditional Arabic, serif" },
  { value: "Arabic Typesetting", label: "Arabic Typesetting", family: "Arabic Typesetting, serif" },
  { value: "Microsoft Sans Serif", label: "Microsoft Sans Serif", family: "Microsoft Sans Serif, sans-serif" },
  { value: "Segoe UI", label: "Segoe UI", family: "Segoe UI, sans-serif" },
  { value: "Amiri", label: "Amiri", family: "Amiri, serif" },
  { value: "Cairo", label: "Cairo", family: "Cairo, sans-serif" },
]

// 法语字体选项
export const frenchFonts: FontOption[] = [
  { value: "Times New Roman", label: "Times New Roman", family: "Times New Roman, serif" },
  { value: "Arial", label: "Arial", family: "Arial, sans-serif" },
  { value: "Calibri", label: "Calibri", family: "Calibri, sans-serif" },
  { value: "Georgia", label: "Georgia", family: "Georgia, serif" },
  { value: "Verdana", label: "Verdana", family: "Verdana, sans-serif" },
  { value: "Garamond", label: "Garamond", family: "Garamond, serif" },
  { value: "Palatino", label: "Palatino", family: "Palatino, serif" },
  { value: "Minion Pro", label: "Minion Pro", family: "Minion Pro, serif" },
  { value: "Myriad Pro", label: "Myriad Pro", family: "Myriad Pro, sans-serif" },
  { value: "Optima", label: "Optima", family: "Optima, sans-serif" },
]

// 德语字体选项
export const germanFonts: FontOption[] = [
  { value: "Times New Roman", label: "Times New Roman", family: "Times New Roman, serif" },
  { value: "Arial", label: "Arial", family: "Arial, sans-serif" },
  { value: "Calibri", label: "Calibri", family: "Calibri, sans-serif" },
  { value: "Georgia", label: "Georgia", family: "Georgia, serif" },
  { value: "Verdana", label: "Verdana", family: "Verdana, sans-serif" },
  { value: "Tahoma", label: "Tahoma", family: "Tahoma, sans-serif" },
  { value: "Book Antiqua", label: "Book Antiqua", family: "Book Antiqua, serif" },
  { value: "Palatino", label: "Palatino", family: "Palatino, serif" },
  { value: "Franklin Gothic Medium", label: "Franklin Gothic Medium", family: "Franklin Gothic Medium, sans-serif" },
  { value: "Cambria", label: "Cambria", family: "Cambria, serif" },
]

// 西班牙语字体选项
export const spanishFonts: FontOption[] = [
  { value: "Times New Roman", label: "Times New Roman", family: "Times New Roman, serif" },
  { value: "Arial", label: "Arial", family: "Arial, sans-serif" },
  { value: "Calibri", label: "Calibri", family: "Calibri, sans-serif" },
  { value: "Georgia", label: "Georgia", family: "Georgia, serif" },
  { value: "Verdana", label: "Verdana", family: "Verdana, sans-serif" },
  { value: "Garamond", label: "Garamond", family: "Garamond, serif" },
  { value: "Palatino", label: "Palatino", family: "Palatino, serif" },
  { value: "Book Antiqua", label: "Book Antiqua", family: "Book Antiqua, serif" },
  { value: "Trebuchet MS", label: "Trebuchet MS", family: "Trebuchet MS, sans-serif" },
  { value: "Cambria", label: "Cambria", family: "Cambria, serif" },
]

// 越南语字体选项
export const vietnameseFonts: FontOption[] = [
  { value: "Times New Roman", label: "Times New Roman", family: "Times New Roman, serif" },
  { value: "Arial", label: "Arial", family: "Arial, sans-serif" },
  { value: "Calibri", label: "Calibri", family: "Calibri, sans-serif" },
  { value: "Tahoma", label: "Tahoma", family: "Tahoma, sans-serif" },
  { value: "Verdana", label: "Verdana", family: "Verdana, sans-serif" },
  { value: "Georgia", label: "Georgia", family: "Georgia, serif" },
  { value: "VNI-Times", label: "VNI-Times", family: "VNI-Times, serif" },
  { value: "Arial Unicode MS", label: "Arial Unicode MS", family: "Arial Unicode MS, sans-serif" },
  { value: "Be Vietnam Pro", label: "Be Vietnam Pro", family: "Be Vietnam Pro, sans-serif" },
  { value: "Inter", label: "Inter", family: "Inter, sans-serif" },
]

export const getFontOptions = (language = 'en'): FontOption[] => {

  switch (language) {
    case "zh":
    case "zh-CN":
      return chineseFonts
    case "zh-TW":
      return traditionalChineseFonts
    case "ja":
      return japaneseFonts
    case "ko":
      return koreanFonts
    case "ru":
      return russianFonts
    case "ar":
      return arabicFonts
    case "fr":
      return frenchFonts
    case "de":
      return germanFonts
    case "es":
      return spanishFonts
    case "vi":
      return vietnameseFonts
    case "en":
    default:
      return englishFonts
  }
}

// Hook for getting localized font options
export function useLocalizedFonts(): FontOption[] {
  const { i18n } = useTranslation()
  const currentLanguage = i18n.resolvedLanguage || "en"

  return getFontOptions(currentLanguage)
}

export const getFontSizes = (language = 'en'): FontSizeOption[] => {

  switch (language) {
    case "zh":
    case "zh-CN":
    case "zh-TW":
      return chineseFontSizes
    case "en":
    case "ja":
    case "ko":
    case "ru":
    case "ar":
    case "fr":
    case "de":
    case "es":
    case "vi":
    default:
      return englishFontSizes
  }
}

// Hook for getting localized font size options
export function useLocalizedFontSizes(): FontSizeOption[] {
  const { i18n } = useTranslation()
  const currentLanguage = i18n.resolvedLanguage || "en"
  return getFontSizes(currentLanguage)
}



export function getIndentSetting(language = 'en'): { unit: "char" | "pt"; value: number } {
  switch (language) {
    case "zh":
    case "zh-CN":
    case "zh-TW":
    case "ja":
    case "ko":
      return { unit: "char", value: 2 } // 中文、日文、韩文：2 字符
    case "ar":
      return { unit: "pt", value: 16 } // 阿拉伯语：16pt 缩进（从右到左书写需要更大缩进）
    case "vi":
      return { unit: "pt", value: 12 } // 越南语：12pt 缩进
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