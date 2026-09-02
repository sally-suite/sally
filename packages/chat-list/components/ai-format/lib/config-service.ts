import { getIndentSetting } from "chat-list/utils/i18n-fonts";
import type { PresetConfig } from "./types"
import { getI18n } from "react-i18next"

const buildDefaultPresets = (): PresetConfig[] => {

  const i18n = getI18n();
  const currentLanguage = i18n.resolvedLanguage || 'en-US';
  const { unit: textIndentUnit, value: textIndent } = getIndentSetting(currentLanguage);

  // 根据语言返回不同的预设配置
  switch (currentLanguage) {
    case 'en-US':
      return getEnglishPresets(textIndent, textIndentUnit);
    case 'fr':
      return getFrenchPresets(textIndent, textIndentUnit);
    case 'es':
      return getSpanishPresets(textIndent, textIndentUnit);
    case 'ru':
      return getRussianPresets(textIndent, textIndentUnit);
    case 'ja':
      return getJapanesePresets(textIndent, textIndentUnit);
    case 'ko':
      return getKoreanPresets(textIndent, textIndentUnit);
    case 'vi':
      return getVietnamesePresets(textIndent, textIndentUnit);
    case 'de':
      return getGermanPresets(textIndent, textIndentUnit);
    case 'ar':
      return getArabicPresets(textIndent, textIndentUnit);
    case 'zh-CN':
    case 'zh-TW':
      return getChinesePresets(textIndent, textIndentUnit);
    default:
      return getEnglishPresets(textIndent, textIndentUnit);
  }
}


const getChinesePresets = (textIndent: number, textIndentUnit: 'pt' | 'char'): PresetConfig[] => {
  return [
    {
      id: "academic",
      name: "学术论文",
      description: "适合学术研究、期刊论文",
      elements: {
        title: {
          fontSize: 22,
          lineHeight: 1.5,
          fontFamily: "SimHei",
          spacingBefore: 24,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.5,
          fontFamily: "SimHei",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H2: {
          fontSize: 15,
          lineHeight: 1.5,
          fontFamily: "SimHei",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H3: {
          fontSize: 14,
          lineHeight: 1.5,
          fontFamily: "SimHei",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H4: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "SimSun",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#000000",
        },
        paragraph: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "SimSun",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#000000",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "business",
      name: "商务报告",
      description: "适合工作汇报、商业方案",
      elements: {
        title: {
          fontSize: 20,
          lineHeight: 1.3,
          fontFamily: "Microsoft YaHei",
          spacingBefore: 24,
          spacingAfter: 18,
          fontWeight: "bold",
          color: "#1a365d",
        },
        H1: {
          fontSize: 18,
          lineHeight: 1.3,
          fontFamily: "Microsoft YaHei",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#2d3748",
        },
        H2: {
          fontSize: 16,
          lineHeight: 1.4,
          fontFamily: "Microsoft YaHei",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#4a5568",
        },
        H3: {
          fontSize: 14,
          lineHeight: 1.4,
          fontFamily: "Microsoft YaHei",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#718096",
        },
        H4: {
          fontSize: 12,            // 与段落相同
          lineHeight: 1.4,
          fontFamily: "Microsoft YaHei",
          spacingBefore: 8,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#718096",
        },
        paragraph: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Microsoft YaHei",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#2d3748",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "government",
      name: "公文样式",
      description: "适合政府文件、正式公文",
      elements: {
        title: {
          fontSize: 18,
          lineHeight: 1.5,
          fontFamily: "SimSun",
          spacingBefore: 24,
          spacingAfter: 24,
          fontWeight: "bold",
          color: "#000000",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.5,
          fontFamily: "SimSun",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H2: {
          fontSize: 15,
          lineHeight: 1.5,
          fontFamily: "SimSun",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H3: {
          fontSize: 14,
          lineHeight: 1.5,
          fontFamily: "SimSun",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H4: {
          fontSize: 14,            // 与段落相同（公文段落14）
          lineHeight: 2,
          fontFamily: "SimSun",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#000000",
        },
        paragraph: {
          fontSize: 14,
          lineHeight: 2,
          fontFamily: "SimSun",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#000000",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "modern",
      name: "现代简约",
      description: "简洁大方的现代排版",
      elements: {
        title: {
          fontSize: 24,
          lineHeight: 1.2,
          fontFamily: "Microsoft YaHei",
          spacingBefore: 24,
          spacingAfter: 16,
          fontWeight: "bold",
          color: "#111827",
        },
        H1: {
          fontSize: 20,
          lineHeight: 1.3,
          fontFamily: "Microsoft YaHei",
          spacingBefore: 20,
          spacingAfter: 12,
          fontWeight: "600",
          color: "#1f2937",
        },
        H2: {
          fontSize: 16,
          lineHeight: 1.4,
          fontFamily: "Microsoft YaHei",
          spacingBefore: 16,
          spacingAfter: 8,
          fontWeight: "600",
          color: "#374151",
        },
        H3: {
          fontSize: 14,
          lineHeight: 1.5,
          fontFamily: "Microsoft YaHei",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "500",
          color: "#4b5563",
        },
        H4: {
          fontSize: 14,            // 与段落相同
          lineHeight: 1.5,
          fontFamily: "Microsoft YaHei",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "400",
          color: "#6b7280",
        },
        paragraph: {
          fontSize: 14,
          lineHeight: 1.5,
          fontFamily: "Microsoft YaHei",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#374151",
        },
        image: {
          alignment: "center",
        },
      },
    },
  ];
};


// 英语预设
const getEnglishPresets = (textIndent: number, textIndentUnit: 'pt' | 'char'): PresetConfig[] => {
  return [
    {
      id: "academic",
      name: "Academic Paper",
      description: "Suitable for academic research and journal papers",
      elements: {
        title: {
          fontSize: 18,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 24,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H4: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#000000",
        },
        paragraph: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#000000",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "business",
      name: "Business Report",
      description: "Suitable for work reports and business proposals",
      elements: {
        title: {
          fontSize: 20,
          lineHeight: 1.3,
          fontFamily: "Arial",
          spacingBefore: 24,
          spacingAfter: 18,
          fontWeight: "bold",
          color: "#1a365d",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.3,
          fontFamily: "Arial",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#2d3748",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.4,
          fontFamily: "Arial",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#4a5568",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.4,
          fontFamily: "Arial",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#718096",
        },
        H4: {
          fontSize: 11,
          lineHeight: 1.4,
          fontFamily: "Arial",
          spacingBefore: 8,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#718096",
        },
        paragraph: {
          fontSize: 11,
          lineHeight: 1.6,
          fontFamily: "Arial",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#2d3748",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "modern",
      name: "Modern Style",
      description: "Clean and modern typography",
      elements: {
        title: {
          fontSize: 24,
          lineHeight: 1.2,
          fontFamily: "Calibri",
          spacingBefore: 24,
          spacingAfter: 16,
          fontWeight: "bold",
          color: "#111827",
        },
        H1: {
          fontSize: 18,
          lineHeight: 1.3,
          fontFamily: "Calibri",
          spacingBefore: 20,
          spacingAfter: 12,
          fontWeight: "600",
          color: "#1f2937",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.4,
          fontFamily: "Calibri",
          spacingBefore: 16,
          spacingAfter: 8,
          fontWeight: "600",
          color: "#374151",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Calibri",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "500",
          color: "#4b5563",
        },
        H4: {
          fontSize: 11,
          lineHeight: 1.5,
          fontFamily: "Calibri",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "400",
          color: "#6b7280",
        },
        paragraph: {
          fontSize: 11,
          lineHeight: 1.6,
          fontFamily: "Calibri",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#374151",
        },
        image: {
          alignment: "center",
        },
      },
    },
  ];
};

// 法语预设
const getFrenchPresets = (textIndent: number, textIndentUnit: 'pt' | 'char'): PresetConfig[] => {
  return [
    {
      id: "academic",
      name: "Article Académique",
      description: "Adapté pour la recherche académique et les articles de revues",
      elements: {
        title: {
          fontSize: 18,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 24,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H4: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#000000",
        },
        paragraph: {
          fontSize: 12,
          lineHeight: 1.8,
          fontFamily: "Times New Roman",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#000000",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "business",
      name: "Rapport Commercial",
      description: "Adapté pour les rapports de travail et les propositions commerciales",
      elements: {
        title: {
          fontSize: 20,
          lineHeight: 1.3,
          fontFamily: "Arial",
          spacingBefore: 24,
          spacingAfter: 18,
          fontWeight: "bold",
          color: "#1a365d",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.3,
          fontFamily: "Arial",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#2d3748",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.4,
          fontFamily: "Arial",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#4a5568",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.4,
          fontFamily: "Arial",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#718096",
        },
        H4: {
          fontSize: 11,
          lineHeight: 1.4,
          fontFamily: "Arial",
          spacingBefore: 8,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#a0aec0",
        },
        paragraph: {
          fontSize: 11,
          lineHeight: 1.6,
          fontFamily: "Arial",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#2d3748",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "modern",
      name: "Style Moderne",
      description: "Typographie épurée et moderne",
      elements: {
        title: {
          fontSize: 24,
          lineHeight: 1.2,
          fontFamily: "Calibri",
          spacingBefore: 24,
          spacingAfter: 16,
          fontWeight: "bold",
          color: "#111827",
        },
        H1: {
          fontSize: 18,
          lineHeight: 1.3,
          fontFamily: "Calibri",
          spacingBefore: 20,
          spacingAfter: 12,
          fontWeight: "600",
          color: "#1f2937",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.4,
          fontFamily: "Calibri",
          spacingBefore: 16,
          spacingAfter: 8,
          fontWeight: "600",
          color: "#374151",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Calibri",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "500",
          color: "#4b5563",
        },
        H4: {
          fontSize: 11,
          lineHeight: 1.5,
          fontFamily: "Calibri",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "400",
          color: "#6b7280",
        },
        paragraph: {
          fontSize: 11,
          lineHeight: 1.6,
          fontFamily: "Calibri",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#374151",
        },
        image: {
          alignment: "center",
        },
      },
    },
  ];
};


const getSpanishPresets = (textIndent: number, textIndentUnit: 'pt' | 'char'): PresetConfig[] => {
  return [
    {
      id: "academic",
      name: "Artículo Académico",
      description: "Adecuado para investigación académica y artículos de revistas",
      elements: {
        title: {
          fontSize: 18,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 24,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H4: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#000000",
        },
        paragraph: {
          fontSize: 12,
          lineHeight: 1.8,
          fontFamily: "Times New Roman",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#000000",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "business",
      name: "Informe Comercial",
      description: "Adecuado para informes de trabajo y propuestas comerciales",
      elements: {
        title: {
          fontSize: 20,
          lineHeight: 1.3,
          fontFamily: "Arial",
          spacingBefore: 24,
          spacingAfter: 18,
          fontWeight: "bold",
          color: "#1a365d",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.3,
          fontFamily: "Arial",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#2d3748",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.4,
          fontFamily: "Arial",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#4a5568",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.4,
          fontFamily: "Arial",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#718096",
        },
        H4: {
          fontSize: 11,
          lineHeight: 1.4,
          fontFamily: "Arial",
          spacingBefore: 8,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#a0aec0",
        },
        paragraph: {
          fontSize: 11,
          lineHeight: 1.6,
          fontFamily: "Arial",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#2d3748",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "modern",
      name: "Estilo Moderno",
      description: "Tipografía limpia y moderna",
      elements: {
        title: {
          fontSize: 24,
          lineHeight: 1.2,
          fontFamily: "Calibri",
          spacingBefore: 24,
          spacingAfter: 16,
          fontWeight: "bold",
          color: "#111827",
        },
        H1: {
          fontSize: 18,
          lineHeight: 1.3,
          fontFamily: "Calibri",
          spacingBefore: 20,
          spacingAfter: 12,
          fontWeight: "600",
          color: "#1f2937",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.4,
          fontFamily: "Calibri",
          spacingBefore: 16,
          spacingAfter: 8,
          fontWeight: "600",
          color: "#374151",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Calibri",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "500",
          color: "#4b5563",
        },
        H4: {
          fontSize: 11,
          lineHeight: 1.5,
          fontFamily: "Calibri",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "400",
          color: "#6b7280",
        },
        paragraph: {
          fontSize: 11,
          lineHeight: 1.6,
          fontFamily: "Calibri",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#374151",
        },
        image: {
          alignment: "center",
        },
      },
    },
  ];
};

const getRussianPresets = (textIndent: number, textIndentUnit: 'pt' | 'char'): PresetConfig[] => {
  return [
    {
      id: "academic",
      name: "Научная статья",
      description: "Подходит для научных исследований и журнальных статей",
      elements: {
        title: {
          fontSize: 18,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 24,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H4: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#000000",
        },
        paragraph: {
          fontSize: 12,
          lineHeight: 1.8,
          fontFamily: "Times New Roman",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#000000",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "business",
      name: "Деловой отчет",
      description: "Подходит для рабочих отчетов и коммерческих предложений",
      elements: {
        title: {
          fontSize: 20,
          lineHeight: 1.3,
          fontFamily: "Arial",
          spacingBefore: 24,
          spacingAfter: 18,
          fontWeight: "bold",
          color: "#1a365d",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.3,
          fontFamily: "Arial",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#2d3748",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.4,
          fontFamily: "Arial",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#4a5568",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.4,
          fontFamily: "Arial",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#718096",
        },
        H4: {
          fontSize: 11,
          lineHeight: 1.4,
          fontFamily: "Arial",
          spacingBefore: 8,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#a0aec0",
        },
        paragraph: {
          fontSize: 11,
          lineHeight: 1.6,
          fontFamily: "Arial",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#2d3748",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "modern",
      name: "Современный стиль",
      description: "Чистая и современная типографика",
      elements: {
        title: {
          fontSize: 24,
          lineHeight: 1.2,
          fontFamily: "Calibri",
          spacingBefore: 24,
          spacingAfter: 16,
          fontWeight: "bold",
          color: "#111827",
        },
        H1: {
          fontSize: 18,
          lineHeight: 1.3,
          fontFamily: "Calibri",
          spacingBefore: 20,
          spacingAfter: 12,
          fontWeight: "600",
          color: "#1f2937",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.4,
          fontFamily: "Calibri",
          spacingBefore: 16,
          spacingAfter: 8,
          fontWeight: "600",
          color: "#374151",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Calibri",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "500",
          color: "#4b5563",
        },
        H4: {
          fontSize: 11,
          lineHeight: 1.5,
          fontFamily: "Calibri",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "400",
          color: "#6b7280",
        },
        paragraph: {
          fontSize: 11,
          lineHeight: 1.6,
          fontFamily: "Calibri",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#374151",
        },
        image: {
          alignment: "center",
        },
      },
    },
  ];
};


const getJapanesePresets = (textIndent: number, textIndentUnit: 'pt' | 'char'): PresetConfig[] => {
  return [
    {
      id: "academic",
      name: "学術論文",
      description: "学術研究や学術誌の論文に適している",
      elements: {
        title: {
          fontSize: 18,
          lineHeight: 1.5,
          fontFamily: "MS Mincho",
          spacingBefore: 24,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.5,
          fontFamily: "MS Mincho",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.5,
          fontFamily: "MS Mincho",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "MS Mincho",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H4: {
          fontSize: 10.5,
          lineHeight: 1.5,
          fontFamily: "MS Mincho",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#000000",
        },
        paragraph: {
          fontSize: 10.5,
          lineHeight: 1.8,
          fontFamily: "MS Mincho",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#000000",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "business",
      name: "ビジネス報告書",
      description: "業務報告書や商業提案書に適している",
      elements: {
        title: {
          fontSize: 20,
          lineHeight: 1.3,
          fontFamily: "MS Gothic",
          spacingBefore: 24,
          spacingAfter: 18,
          fontWeight: "bold",
          color: "#1a365d",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.3,
          fontFamily: "MS Gothic",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#2d3748",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.4,
          fontFamily: "MS Gothic",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#4a5568",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.4,
          fontFamily: "MS Gothic",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#718096",
        },
        H4: {
          fontSize: 10.5,
          lineHeight: 1.4,
          fontFamily: "MS Gothic",
          spacingBefore: 8,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#a0aec0",
        },
        paragraph: {
          fontSize: 10.5,
          lineHeight: 1.6,
          fontFamily: "MS Gothic",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#2d3748",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "modern",
      name: "モダンスタイル",
      description: "清潔で現代的なタイポグラフィ",
      elements: {
        title: {
          fontSize: 24,
          lineHeight: 1.2,
          fontFamily: "Meiryo",
          spacingBefore: 24,
          spacingAfter: 16,
          fontWeight: "bold",
          color: "#111827",
        },
        H1: {
          fontSize: 18,
          lineHeight: 1.3,
          fontFamily: "Meiryo",
          spacingBefore: 20,
          spacingAfter: 12,
          fontWeight: "600",
          color: "#1f2937",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.4,
          fontFamily: "Meiryo",
          spacingBefore: 16,
          spacingAfter: 8,
          fontWeight: "600",
          color: "#374151",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Meiryo",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "500",
          color: "#4b5563",
        },
        H4: {
          fontSize: 10.5,
          lineHeight: 1.5,
          fontFamily: "Meiryo",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "400",
          color: "#6b7280",
        },
        paragraph: {
          fontSize: 10.5,
          lineHeight: 1.6,
          fontFamily: "Meiryo",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#374151",
        },
        image: {
          alignment: "center",
        },
      },
    },
  ];
};


const getKoreanPresets = (textIndent: number, textIndentUnit: 'pt' | 'char'): PresetConfig[] => {
  return [
    {
      id: "academic",
      name: "학술논문",
      description: "학술 연구 및 학술지 논문에 적합",
      elements: {
        title: {
          fontSize: 18,
          lineHeight: 1.5,
          fontFamily: "Batang",
          spacingBefore: 24,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.5,
          fontFamily: "Batang",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.5,
          fontFamily: "Batang",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Batang",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H4: {
          fontSize: 10,
          lineHeight: 1.5,
          fontFamily: "Batang",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#000000",
        },
        paragraph: {
          fontSize: 10,
          lineHeight: 1.8,
          fontFamily: "Batang",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#000000",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "business",
      name: "업무보고서",
      description: "업무 보고서 및 사업 제안서에 적합",
      elements: {
        title: {
          fontSize: 20,
          lineHeight: 1.3,
          fontFamily: "Malgun Gothic",
          spacingBefore: 24,
          spacingAfter: 18,
          fontWeight: "bold",
          color: "#1a365d",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.3,
          fontFamily: "Malgun Gothic",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#2d3748",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.4,
          fontFamily: "Malgun Gothic",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#4a5568",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.4,
          fontFamily: "Malgun Gothic",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#718096",
        },
        H4: {
          fontSize: 10,
          lineHeight: 1.4,
          fontFamily: "Malgun Gothic",
          spacingBefore: 8,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#a0aec0",
        },
        paragraph: {
          fontSize: 10,
          lineHeight: 1.6,
          fontFamily: "Malgun Gothic",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#2d3748",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "modern",
      name: "모던 스타일",
      description: "깔끔하고 현대적인 타이포그래피",
      elements: {
        title: {
          fontSize: 24,
          lineHeight: 1.2,
          fontFamily: "Noto Sans KR",
          spacingBefore: 24,
          spacingAfter: 16,
          fontWeight: "bold",
          color: "#111827",
        },
        H1: {
          fontSize: 18,
          lineHeight: 1.3,
          fontFamily: "Noto Sans KR",
          spacingBefore: 20,
          spacingAfter: 12,
          fontWeight: "600",
          color: "#1f2937",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.4,
          fontFamily: "Noto Sans KR",
          spacingBefore: 16,
          spacingAfter: 8,
          fontWeight: "600",
          color: "#374151",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Noto Sans KR",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "500",
          color: "#4b5563",
        },
        H4: {
          fontSize: 10,
          lineHeight: 1.5,
          fontFamily: "Noto Sans KR",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "400",
          color: "#6b7280",
        },
        paragraph: {
          fontSize: 10,
          lineHeight: 1.6,
          fontFamily: "Noto Sans KR",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#374151",
        },
        image: {
          alignment: "center",
        },
      },
    },
  ];
};

const getVietnamesePresets = (textIndent: number, textIndentUnit: 'pt' | 'char'): PresetConfig[] => {
  return [
    {
      id: "academic",
      name: "Bài báo học thuật",
      description: "Phù hợp cho nghiên cứu học thuật và bài báo tạp chí",
      elements: {
        title: {
          fontSize: 18,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 24,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H4: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#000000",
        },
        paragraph: {
          fontSize: 12,
          lineHeight: 1.8,
          fontFamily: "Times New Roman",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#000000",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "business",
      name: "Báo cáo kinh doanh",
      description: "Phù hợp cho báo cáo công việc và đề xuất kinh doanh",
      elements: {
        title: {
          fontSize: 20,
          lineHeight: 1.3,
          fontFamily: "Arial",
          spacingBefore: 24,
          spacingAfter: 18,
          fontWeight: "bold",
          color: "#1a365d",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.3,
          fontFamily: "Arial",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#2d3748",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.4,
          fontFamily: "Arial",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#4a5568",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.4,
          fontFamily: "Arial",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#718096",
        },
        H4: {
          fontSize: 11,
          lineHeight: 1.4,
          fontFamily: "Arial",
          spacingBefore: 8,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#a0aec0",
        },
        paragraph: {
          fontSize: 11,
          lineHeight: 1.6,
          fontFamily: "Arial",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#2d3748",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "modern",
      name: "Phong cách hiện đại",
      description: "Kiểu chữ sạch sẽ và hiện đại",
      elements: {
        title: {
          fontSize: 24,
          lineHeight: 1.2,
          fontFamily: "Calibri",
          spacingBefore: 24,
          spacingAfter: 16,
          fontWeight: "bold",
          color: "#111827",
        },
        H1: {
          fontSize: 18,
          lineHeight: 1.3,
          fontFamily: "Calibri",
          spacingBefore: 20,
          spacingAfter: 12,
          fontWeight: "600",
          color: "#1f2937",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.4,
          fontFamily: "Calibri",
          spacingBefore: 16,
          spacingAfter: 8,
          fontWeight: "600",
          color: "#374151",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Calibri",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "500",
          color: "#4b5563",
        },
        H4: {
          fontSize: 11,
          lineHeight: 1.5,
          fontFamily: "Calibri",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "400",
          color: "#6b7280",
        },
        paragraph: {
          fontSize: 11,
          lineHeight: 1.6,
          fontFamily: "Calibri",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#374151",
        },
        image: {
          alignment: "center",
        },
      },
    },
  ];
};

const getGermanPresets = (textIndent: number, textIndentUnit: 'pt' | 'char'): PresetConfig[] => {
  return [
    {
      id: "academic",
      name: "Wissenschaftlicher Artikel",
      description: "Geeignet für wissenschaftliche Forschung und Zeitschriftenartikel",
      elements: {
        title: {
          fontSize: 18,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 24,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H4: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Times New Roman",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#000000",
        },
        paragraph: {
          fontSize: 12,
          lineHeight: 1.8,
          fontFamily: "Times New Roman",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#000000",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "business",
      name: "Geschäftsbericht",
      description: "Geeignet für Arbeitsberichte und Geschäftsvorschläge",
      elements: {
        title: {
          fontSize: 20,
          lineHeight: 1.3,
          fontFamily: "Arial",
          spacingBefore: 24,
          spacingAfter: 18,
          fontWeight: "bold",
          color: "#1a365d",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.3,
          fontFamily: "Arial",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#2d3748",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.4,
          fontFamily: "Arial",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#4a5568",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.4,
          fontFamily: "Arial",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#718096",
        },
        H4: {
          fontSize: 11,
          lineHeight: 1.4,
          fontFamily: "Arial",
          spacingBefore: 8,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#a0aec0",
        },
        paragraph: {
          fontSize: 11,
          lineHeight: 1.6,
          fontFamily: "Arial",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#2d3748",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "modern",
      name: "Moderner Stil",
      description: "Saubere und moderne Typografie",
      elements: {
        title: {
          fontSize: 24,
          lineHeight: 1.2,
          fontFamily: "Calibri",
          spacingBefore: 24,
          spacingAfter: 16,
          fontWeight: "bold",
          color: "#111827",
        },
        H1: {
          fontSize: 18,
          lineHeight: 1.3,
          fontFamily: "Calibri",
          spacingBefore: 20,
          spacingAfter: 12,
          fontWeight: "600",
          color: "#1f2937",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.4,
          fontFamily: "Calibri",
          spacingBefore: 16,
          spacingAfter: 8,
          fontWeight: "600",
          color: "#374151",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Calibri",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "500",
          color: "#4b5563",
        },
        H4: {
          fontSize: 11,
          lineHeight: 1.5,
          fontFamily: "Calibri",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "400",
          color: "#6b7280",
        },
        paragraph: {
          fontSize: 11,
          lineHeight: 1.6,
          fontFamily: "Calibri",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#374151",
        },
        image: {
          alignment: "center",
        },
      },
    },
  ];
};

const getArabicPresets = (textIndent: number, textIndentUnit: 'pt' | 'char'): PresetConfig[] => {
  return [
    {
      id: "academic",
      name: "مقال أكاديمي",
      description: "مناسب للبحث الأكاديمي ومقالات المجلات",
      elements: {
        title: {
          fontSize: 18,
          lineHeight: 1.5,
          fontFamily: "Traditional Arabic",
          spacingBefore: 24,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.5,
          fontFamily: "Traditional Arabic",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#000000",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.5,
          fontFamily: "Traditional Arabic",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Traditional Arabic",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "bold",
          color: "#000000",
        },
        H4: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Traditional Arabic",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#000000",
        },
        paragraph: {
          fontSize: 12,
          lineHeight: 1.8,
          fontFamily: "Traditional Arabic",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#000000",
          textAlign: "right",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "business",
      name: "تقرير تجاري",
      description: "مناسب لتقارير العمل والمقترحات التجارية",
      elements: {
        title: {
          fontSize: 20,
          lineHeight: 1.3,
          fontFamily: "Simplified Arabic",
          spacingBefore: 24,
          spacingAfter: 18,
          fontWeight: "bold",
          color: "#1a365d",
        },
        H1: {
          fontSize: 16,
          lineHeight: 1.3,
          fontFamily: "Simplified Arabic",
          spacingBefore: 18,
          spacingAfter: 12,
          fontWeight: "bold",
          color: "#2d3748",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.4,
          fontFamily: "Simplified Arabic",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#4a5568",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.4,
          fontFamily: "Simplified Arabic",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "600",
          color: "#718096",
        },
        H4: {
          fontSize: 11,
          lineHeight: 1.4,
          fontFamily: "Simplified Arabic",
          spacingBefore: 8,
          spacingAfter: 4,
          fontWeight: "normal",
          color: "#a0aec0",
        },
        paragraph: {
          fontSize: 11,
          lineHeight: 1.6,
          fontFamily: "Simplified Arabic",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#2d3748",
          textAlign: "right",
        },
        image: {
          alignment: "center",
        },
      },
    },
    {
      id: "modern",
      name: "نمط حديث",
      description: "طباعة نظيفة وحديثة",
      elements: {
        title: {
          fontSize: 24,
          lineHeight: 1.2,
          fontFamily: "Segoe UI",
          spacingBefore: 24,
          spacingAfter: 16,
          fontWeight: "bold",
          color: "#111827",
        },
        H1: {
          fontSize: 18,
          lineHeight: 1.3,
          fontFamily: "Segoe UI",
          spacingBefore: 20,
          spacingAfter: 12,
          fontWeight: "600",
          color: "#1f2937",
        },
        H2: {
          fontSize: 14,
          lineHeight: 1.4,
          fontFamily: "Segoe UI",
          spacingBefore: 16,
          spacingAfter: 8,
          fontWeight: "600",
          color: "#374151",
        },
        H3: {
          fontSize: 12,
          lineHeight: 1.5,
          fontFamily: "Segoe UI",
          spacingBefore: 12,
          spacingAfter: 6,
          fontWeight: "500",
          color: "#4b5563",
        },
        H4: {
          fontSize: 11,
          lineHeight: 1.5,
          fontFamily: "Segoe UI",
          spacingBefore: 10,
          spacingAfter: 4,
          fontWeight: "400",
          color: "#6b7280",
        },
        paragraph: {
          fontSize: 11,
          lineHeight: 1.6,
          fontFamily: "Segoe UI",
          spacingBefore: 0,
          spacingAfter: 12,
          textIndent,
          textIndentUnit,
          color: "#374151",
          textAlign: "right",
        },
        image: {
          alignment: "center",
        },
      },
    },
  ];
};


// 配置服务类
export class ConfigService {
  private static instance: ConfigService
  private presets: PresetConfig[]
  private storageKey = "ai-typography-presets-"

  private constructor() {
    // 从本地存储加载预设，如果没有则使用默认预设
    const savedPresets = this.loadFromStorage();
    this.presets = savedPresets || buildDefaultPresets();
  }

  // 单例模式获取实例
  public static getInstance(): ConfigService {
    if (!ConfigService.instance) {
      ConfigService.instance = new ConfigService()
    }
    return ConfigService.instance
  }

  // 从本地存储加载预设
  private loadFromStorage(): PresetConfig[] | null {
    if (typeof window === "undefined") return null

    try {
      const lang = getI18n().resolvedLanguage || 'en-US';
      const savedData = localStorage.getItem(this.storageKey + lang)
      return savedData ? JSON.parse(savedData) : null
    } catch (error) {
      console.error("Failed to load presets from storage:", error)
      return null
    }
  }

  // 保存预设到本地存储
  private saveToStorage(): void {
    if (typeof window === "undefined") return

    try {
      const lang = getI18n().resolvedLanguage || 'en-US';
      localStorage.setItem(this.storageKey + lang, JSON.stringify(this.presets))
    } catch (error) {
      console.error("Failed to save presets to storage:", error)
    }
  }

  // 获取所有预设
  public getAllPresets(): PresetConfig[] {
    return [...this.presets]
  }

  // 应用企业版管理端下发的远程模板（仅在拉取成功时调用，不写入本地存储，失败时保持默认）
  public setRemotePresets(presets: PresetConfig[]): void {
    if (!presets || presets.length === 0) return
    this.presets = [...presets]
  }

  // 获取指定预设
  public getPreset(presetId: string): PresetConfig | undefined {
    return this.presets.find((preset) => preset.id === presetId)
  }

  // 更新预设
  public updatePreset(updatedPreset: PresetConfig): boolean {
    const index = this.presets.findIndex((preset) => preset.id === updatedPreset.id)
    if (index !== -1) {
      this.presets[index] = { ...updatedPreset }
      this.saveToStorage()
      return true
    }
    return false
  }

  // 添加新预设
  public addPreset(newPreset: PresetConfig): void {
    this.presets.push(newPreset)
    this.saveToStorage()
  }

  // 删除预设
  public deletePreset(presetId: string): boolean {
    const initialLength = this.presets.length
    this.presets = this.presets.filter((preset) => preset.id !== presetId)
    const deleted = this.presets.length < initialLength
    if (deleted) {
      this.saveToStorage()
    }
    return deleted
  }

  // 重置为默认预设
  public resetToDefaults(): void {
    this.presets = [...defaultPresets]
    this.saveToStorage()
  }
}
