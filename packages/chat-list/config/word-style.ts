import { TABLE_PRESETS } from "chat-list/types/table-styles"
import { NumberingPreset, WordStyleConfig } from "chat-list/types/word-style"
import i18n from 'chat-list/locales/i18n'

export const WORD_STYLE_CONFIG_KEY = 'wordStyleConfig';

export const numberingPresets: NumberingPreset[] = [
    {
        lang: "zh-CN",
        name: "章节编号",
        description: "第一章 1.1. 1.1.1.",
        scheme: "chinese-standard",
        config: {
            h1: {
                enabled: true, format: "chinese", prefix: "第", suffix: "章 ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 1
            },
            h3: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 2
            },
            h4: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 3
            },
            h5: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 4
            },
            h6: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 5
            },
        },
        preview: [
            { level: "一级", example: "第一章 标题1" },
            { level: "二级", example: "1.1. 标题2" },
            { level: "三级", example: "1.1.1. 标题3" },
        ],
    },
    {
        lang: "zh-CN",
        name: "数字章节",
        description: "第1章 1.1 1.1.1",
        scheme: "decimal-chapter",
        config: {
            h1: {
                enabled: true, format: "decimal", prefix: "第", suffix: "章 ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 1
            },
            h3: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 2
            },
            h4: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 3
            },
            h5: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 4
            },
            h6: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 5
            },
        },
        preview: [
            { level: "一级", example: "第1章 标题1" },
            { level: "二级", example: "1.1 标题2" },
            { level: "三级", example: "1.1.1 标题3" },
        ],
    },
    {
        lang: "zh-CN",
        name: "多级编号",
        description: "1. 1.1. 1.1.1.",
        scheme: "decimal-dot",
        config: {
            h1: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 1
            },
            h3: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 2
            },
            h4: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 3
            },
            h5: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 4
            },
            h6: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 5
            },
        },
        preview: [
            { level: "一级", example: "1. 标题1" },
            { level: "二级", example: "1.1. 标题2" },
            { level: "三级", example: "1.1.1. 标题3" },
        ],
    },
    {
        lang: "zh-CN",
        name: "中文标准",
        description: "一、(一) 1.",
        scheme: "decimal-nested",
        config: {
            h1: {
                enabled: true, format: "chinese", prefix: "", suffix: "、",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "chinese", prefix: "(", suffix: ") ",
                standalone: true,
                inheritLevels: 0
            },
            h3: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: true,
                inheritLevels: 0
            },
            h4: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: true,
                inheritLevels: 3
            },
            h5: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 4
            },
            h6: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 5
            },
        },
        preview: [
            { level: "一级", example: "一、标题1" },
            { level: "二级", example: "(一) 标题2" },
            { level: "三级", example: "1. 标题3" },
        ],
    },
    {
        lang: "zh-CN",
        name: "章节标准",
        description: "第一章 第一节 一、",
        scheme: "roman-letter",
        config: {
            h1: {
                enabled: true, format: "chinese", prefix: "第", suffix: "章 ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "chinese", prefix: "第", suffix: "节 ",
                standalone: true,
                inheritLevels: 0
            },
            h3: {
                enabled: true, format: "chinese", prefix: "", suffix: "、",
                standalone: true,
                inheritLevels: 0
            },
            h4: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: true,
                inheritLevels: 0
            },
            h5: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 4
            },
            h6: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 5
            },
        },
        preview: [
            { level: "一级", example: "第一章 标题1" },
            { level: "二级", example: "第一节 标题2" },
            { level: "三级", example: "一、标题3" },
        ],
    },
    {
        lang: "zh-CN",
        name: "章节条",
        description: "第一章 第一节 第一条",
        scheme: "chinese-full",
        config: {
            h1: {
                enabled: true, format: "chinese", prefix: "第", suffix: "章 ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "chinese", prefix: "第", suffix: "节 ",
                standalone: true,
                inheritLevels: 0
            },
            h3: {
                enabled: true, format: "chinese", prefix: "第", suffix: "条 ",
                standalone: true,
                inheritLevels: 0
            },
            h4: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: true,
                inheritLevels: 0
            },
            h5: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 4
            },
            h6: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 5
            },
        },
        preview: [
            { level: "一级", example: "第一章 标题1" },
            { level: "二级", example: "第一节 标题2" },
            { level: "三级", example: "第一条 标题3" },
        ],
    },
    {
        lang: "en-US",
        name: "Standard Academic",
        description: "Chapter 1, 1.1, 1.1.1",
        scheme: "english-standard",
        config: {
            h1: {
                enabled: true, format: "decimal", prefix: "Chapter ", suffix: " ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 1
            },
            h3: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 2
            },
            h4: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 3
            },
            h5: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 4
            },
            h6: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 5
            },
        },
        preview: [
            { level: "1", example: "Chapter 1 Introduction" },
            { level: "2", example: "1.1 Background" },
            { level: "3", example: "1.1.1 Historical Context" },
        ],
    },
    {
        lang: "en-US",
        name: "Technical Manual",
        description: "1, 1.1, 1.1.1 (No Chapter prefix)",
        scheme: "technical-minimal",
        config: {
            h1: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 1
            },
            h3: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 2
            },
            h4: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 3
            },
            h5: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 4
            },
            h6: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 5
            },
        },
        preview: [
            { level: "1", example: "1 System Overview" },
            { level: "2", example: "1.1 Installation" },
            { level: "3", example: "1.1.1 Requirements" },
        ],
    },
    {
        lang: "en-US",
        name: "Legal Format",
        description: "ARTICLE 1, 1.1, 1.1(a)",
        scheme: "legal-format",
        config: {
            h1: {
                enabled: true, format: "decimal", prefix: "ARTICLE ", suffix: ". ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 1
            },
            h3: {
                enabled: true, format: "lowerLetter", prefix: "(", suffix: ") ",
                standalone: false,
                inheritLevels: 2
            },
            h4: {
                enabled: true, format: "lowerRoman", prefix: "(", suffix: ") ",
                standalone: false,
                inheritLevels: 3
            },
            h5: {
                enabled: false, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 0
            },
            h6: {
                enabled: false, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 0
            },
        },
        preview: [
            { level: "1", example: "ARTICLE 1. Definitions" },
            { level: "2", example: "1.1. Scope" },
            { level: "3", example: "(a) General Provisions" },
            { level: "4", example: "(i) Specific Clauses" },
        ],
    },
    {
        lang: "en-US",
        name: "Book Part-Chapter",
        description: "Part I, Chapter 1, 1.1",
        scheme: "book-format",
        config: {
            h1: {
                enabled: true, format: "upperRoman", prefix: "Part ", suffix: " ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "decimal", prefix: "Chapter ", suffix: " ",
                standalone: true,
                inheritLevels: 0
            },
            h3: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 1
            },
            h4: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 2
            },
            h5: {
                enabled: false, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 0
            },
            h6: {
                enabled: false, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 0
            },
        },
        preview: [
            { level: "1", example: "Part I Foundation" },
            { level: "2", example: "Chapter 1 Introduction" },
            { level: "3", example: "1.1 Key Concepts" },
        ],
    },
    {
        lang: "en-US",
        name: "Business Report",
        description: "Section 1, 1.A, 1.A.1",
        scheme: "business-hybrid",
        config: {
            h1: {
                enabled: true, format: "decimal", prefix: "Section ", suffix: " ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "upperLetter", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 1
            },
            h3: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 2
            },
            h4: {
                enabled: true, format: "lowerLetter", prefix: "", suffix: ") ",
                standalone: false,
                inheritLevels: 3
            },
            h5: {
                enabled: false, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 0
            },
            h6: {
                enabled: false, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 0
            },
        },
        preview: [
            { level: "1", example: "Section 1 Executive Summary" },
            { level: "2", example: "1A Market Analysis" },
            { level: "3", example: "1A.1 Key Findings" },
            { level: "4", example: "1A.1a) Revenue Projections" },
        ],
    },
    {
        lang: "en-US",
        name: "Simple Decimal",
        description: "1, 1.1, 1.1.1 (Dot separated)",
        scheme: "decimal-dotted",
        config: {
            h1: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 1
            },
            h3: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 2
            },
            h4: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 3
            },
            h5: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 4
            },
            h6: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 5
            },
        },
        preview: [
            { level: "1", example: "1 Introduction" },
            { level: "2", example: "1.1 Background" },
            { level: "3", example: "1.1.1 Historical Context" },
            { level: "4", example: "1.1.1.1 Early Developments" },
        ],
    },
    {
        lang: "de",
        name: "Kapitel-Nummerierung",
        description: "Kapitel 1, 1.1, 1.1.1",
        scheme: "german-standard",
        config: {
            h1: {
                enabled: true, format: "decimal", prefix: "Kapitel ", suffix: " ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 1
            },
            h3: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 2
            },
            h4: {
                enabled: true, format: "decimal", prefix: "", suffix: ") ",
                standalone: false,
                inheritLevels: 3
            },
            h5: {
                enabled: true, format: "lowerLetter", prefix: "", suffix: ") ",
                standalone: false,
                inheritLevels: 4
            },
            h6: {
                enabled: true, format: "lowerRoman", prefix: "", suffix: ") ",
                standalone: false,
                inheritLevels: 5
            },
        },
        preview: [
            { level: "1", example: "Kapitel 1 Überschrift" },
            { level: "2", example: "1.1 Überschrift" },
            { level: "3", example: "1.1.1 Überschrift" },
            { level: "4", example: "1.1.1.1) Überschrift" },
        ],
    },
    {
        lang: "fr",
        name: "Numérotation des chapitres",
        description: "Chapitre 1, 1.1, 1.1.1",
        scheme: "french-standard",
        config: {
            h1: {
                enabled: true, format: "upperRoman", prefix: "Chapitre ", suffix: " - ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 1
            },
            h3: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 2
            },
            h4: {
                enabled: true, format: "lowerLetter", prefix: "", suffix: ") ",
                standalone: false,
                inheritLevels: 3
            },
            h5: {
                enabled: true, format: "lowerRoman", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 4
            },
            h6: {
                enabled: true, format: "decimal", prefix: "(", suffix: ") ",
                standalone: false,
                inheritLevels: 5
            },
        },
        preview: [
            { level: "1", example: "Chapitre I - Titre" },
            { level: "2", example: "1.1. Titre" },
            { level: "3", example: "1.1.1. Titre" },
            { level: "4", example: "1.1.1.a) Titre" },
        ],
    },
    {
        lang: "es",
        name: "Numeración de capítulos",
        description: "Capítulo 1, 1.1, 1.1.1",
        scheme: "spanish-standard",
        config: {
            h1: {
                enabled: true, format: "decimal", prefix: "Capítulo ", suffix: ". ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 1
            },
            h3: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 2
            },
            h4: {
                enabled: true, format: "lowerLetter", prefix: "", suffix: ") ",
                standalone: false,
                inheritLevels: 3
            },
            h5: {
                enabled: true, format: "lowerRoman", prefix: "", suffix: ") ",
                standalone: false,
                inheritLevels: 4
            },
            h6: {
                enabled: true, format: "decimal", prefix: "(", suffix: ") ",
                standalone: false,
                inheritLevels: 5
            },
        },
        preview: [
            { level: "1", example: "Capítulo 1. Título" },
            { level: "2", example: "1.1. Título" },
            { level: "3", example: "1.1.1. Título" },
            { level: "4", example: "1.1.1.a) Título" },
        ],
    },
    {
        lang: "vi",
        name: "Đánh số chương",
        description: "Chương 1, 1.1, 1.1.1",
        scheme: "vietnamese-standard",
        config: {
            h1: {
                enabled: true, format: "upperRoman", prefix: "Chương ", suffix: ": ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 1
            },
            h3: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 2
            },
            h4: {
                enabled: true, format: "lowerLetter", prefix: "", suffix: ") ",
                standalone: false,
                inheritLevels: 3
            },
            h5: {
                enabled: true, format: "decimal", prefix: "", suffix: ") ",
                standalone: false,
                inheritLevels: 4
            },
            h6: {
                enabled: true, format: "lowerLetter", prefix: "(", suffix: ") ",
                standalone: false,
                inheritLevels: 5
            },
        },
        preview: [
            { level: "1", example: "Chương I: Tiêu đề" },
            { level: "2", example: "1.1. Tiêu đề" },
            { level: "3", example: "1.1.1. Tiêu đề" },
            { level: "4", example: "1.1.1.a) Tiêu đề" },
        ],
    },
    {
        lang: "ko",
        name: "장 번호 매기기",
        description: "제1장, 1.1, 1.1.1",
        scheme: "korean-standard",
        config: {
            h1: {
                enabled: true, format: "decimal", prefix: "제", suffix: "장 ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 1
            },
            h3: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 2
            },
            h4: {
                enabled: true, format: "decimal", prefix: "", suffix: ") ",
                standalone: false,
                inheritLevels: 3
            },
            h5: {
                enabled: true, format: "lowerLetter", prefix: "(", suffix: ") ",
                standalone: false,
                inheritLevels: 4
            },
            h6: {
                enabled: true, format: "lowerRoman", prefix: "", suffix: ") ",
                standalone: false,
                inheritLevels: 5
            },
        },
        preview: [
            { level: "1", example: "제1장 제목" },
            { level: "2", example: "1.1. 제목" },
            { level: "3", example: "1.1.1. 제목" },
            { level: "4", example: "1.1.1.1) 제목" },
        ],
    },
    {
        lang: "ja",
        name: "章番号付け",
        description: "第1章、1.1、1.1.1",
        scheme: "japanese-standard",
        config: {
            h1: {
                enabled: true, format: "decimal", prefix: "第", suffix: "章 ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 1
            },
            h3: {
                enabled: true, format: "decimal", prefix: "", suffix: " ",
                standalone: false,
                inheritLevels: 2
            },
            h4: {
                enabled: true, format: "decimal", prefix: "(", suffix: ") ",
                standalone: false,
                inheritLevels: 3
            },
            h5: {
                enabled: true, format: "lowerLetter", prefix: "", suffix: ") ",
                standalone: false,
                inheritLevels: 4
            },
            h6: {
                enabled: true, format: "lowerRoman", prefix: "", suffix: ") ",
                standalone: false,
                inheritLevels: 5
            },
        },
        preview: [
            { level: "1", example: "第1章 見出し" },
            { level: "2", example: "1.1 見出し" },
            { level: "3", example: "1.1.1 見出し" },
            { level: "4", example: "1.1.1.(1) 見出し" },
        ],
    },
    {
        lang: "ar",
        name: "ترقيم الفصول",
        description: "الفصل ١، ١.١، ١.١.١",
        scheme: "arabic-standard",
        config: {
            h1: {
                enabled: true, format: "decimal", prefix: "الفصل ", suffix: " ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 1
            },
            h3: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 2
            },
            h4: {
                enabled: true, format: "decimal", prefix: "(", suffix: ") ",
                standalone: false,
                inheritLevels: 3
            },
            h5: {
                enabled: true, format: "lowerLetter", prefix: "", suffix: ") ",
                standalone: false,
                inheritLevels: 4
            },
            h6: {
                enabled: true, format: "lowerRoman", prefix: "", suffix: ") ",
                standalone: false,
                inheritLevels: 5
            },
        },
        preview: [
            { level: "1", example: "الفصل 1 العنوان" },
            { level: "2", example: "1.1. العنوان" },
            { level: "3", example: "1.1.1. العنوان" },
            { level: "4", example: "1.1.1.(1) العنوان" },
        ],
    },
    {
        lang: "ru",
        name: "Нумерация глав",
        description: "Глава 1, 1.1, 1.1.1",
        scheme: "russian-standard",
        config: {
            h1: {
                enabled: true, format: "decimal", prefix: "Глава ", suffix: ". ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 1
            },
            h3: {
                enabled: true, format: "decimal", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 2
            },
            h4: {
                enabled: true, format: "decimal", prefix: "", suffix: ") ",
                standalone: false,
                inheritLevels: 3
            },
            h5: {
                enabled: true, format: "lowerLetter", prefix: "", suffix: ") ",
                standalone: false,
                inheritLevels: 4
            },
            h6: {
                enabled: true, format: "lowerRoman", prefix: "", suffix: ") ",
                standalone: false,
                inheritLevels: 5
            },
        },
        preview: [
            { level: "1", example: "Глава 1. Заголовок" },
            { level: "2", example: "1.1. Заголовок" },
            { level: "3", example: "1.1.1. Заголовок" },
            { level: "4", example: "1.1.1.1) Заголовок" },
        ],
    },
    {
        lang: "zh-TW",
        name: "章節編號",
        description: "第一章 1.1. 1.1.1.",
        scheme: "traditional-chinese-standard",
        config: {
            h1: {
                enabled: true, format: "chinese", prefix: "第", suffix: "章 ",
                standalone: true,
                inheritLevels: 0
            },
            h2: {
                enabled: true, format: "decimal", prefix: "", suffix: "、",
                standalone: false,
                inheritLevels: 1
            },
            h3: {
                enabled: true, format: "decimal", prefix: "", suffix: "、",
                standalone: false,
                inheritLevels: 2
            },
            h4: {
                enabled: true, format: "decimal", prefix: "(", suffix: ") ",
                standalone: false,
                inheritLevels: 3
            },
            h5: {
                enabled: true, format: "lowerLetter", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 4
            },
            h6: {
                enabled: true, format: "lowerRoman", prefix: "", suffix: ". ",
                standalone: false,
                inheritLevels: 5
            },
        },
        preview: [
            { level: "1", example: "第一章 標題" },
            { level: "2", example: "1.1、標題" },
            { level: "3", example: "1.1.1、標題" },
            { level: "4", example: "1.1.1.(1) 標題" },
        ],
    },
    {
        lang: 'none',
        name: i18n.t('common.none'),
        description: "No numbering",
        scheme: "none",
        config: {
            h1: { enabled: false, format: "decimal", prefix: "", suffix: "" },
            h2: { enabled: false, format: "decimal", prefix: "", suffix: "" },
            h3: { enabled: false, format: "decimal", prefix: "", suffix: "" },
            h4: { enabled: false, format: "decimal", prefix: "", suffix: "" },
            h5: { enabled: false, format: "decimal", prefix: "", suffix: "" },
            h6: { enabled: false, format: "decimal", prefix: "", suffix: "" },
        },
        preview: [
            { level: "1", example: i18n.t('common.title') + "1" },
            { level: "2", example: i18n.t('common.title') + "2" },
            { level: "3", example: i18n.t('common.title') + "3" },
        ],
    },
]

export const defaultConfig: WordStyleConfig = {
    headings: {
        h1: {
            fontSize: "18",
            fontFamily: "SimHei",
            bold: true,
            alignment: "start",
            spaceBefore: 24,
            spaceAfter: 12,
            lineSpacing: 1.5,
        },
        h2: {
            fontSize: "16",
            fontFamily: "SimHei",
            bold: true,
            alignment: "start",
            spaceBefore: 18,
            spaceAfter: 12,
            lineSpacing: 1.5,
        },
        h3: {
            fontSize: "14",
            fontFamily: "SimSun",
            bold: true,
            alignment: "start",
            spaceBefore: 12,
            spaceAfter: 6,
            lineSpacing: 1.5,
        },
        h4: {
            fontSize: "12",
            fontFamily: "SimSun",
            bold: true,
            alignment: "start",
            spaceBefore: 6,
            spaceAfter: 6,
            lineSpacing: 1.5,
        },
        h5: {
            fontSize: "12",
            fontFamily: "SimSun",
            bold: false,
            alignment: "start",
            spaceBefore: 6,
            spaceAfter: 6,
            lineSpacing: 1.5,
        },
        h6: {
            fontSize: "12",
            fontFamily: "SimSun",
            bold: false,
            alignment: "start",
            spaceBefore: 6,
            spaceAfter: 6,
            lineSpacing: 1.5,
        },
    },
    paragraph: {
        fontSize: 12,
        fontFamily: "SimSun",
        color: "#000000",
        alignment: "start",
        spaceBefore: 0,
        spaceAfter: 6,
        lineSpacing: 1.5,
        firstLineIndent: 24,
    },
    numbering: {
        scheme: "none"
    },
    table: {
        theme: 'THREE_LINE',
        config: TABLE_PRESETS.THREE_LINE
    },
    page: {
        width: 210,
        height: 297,
        marginTop: 25.4,
        marginBottom: 25.4,
        marginLeft: 31.8,
        marginRight: 31.8,
    },
}

export const enUSConfig: WordStyleConfig = {
    headings: {
        h1: { // Document Title
            fontSize: "20",              // typical EN thesis title 18–20 pt
            fontFamily: "Times New Roman",
            bold: true,
            alignment: "start",
            spaceBefore: 36,
            spaceAfter: 24,
            lineSpacing: 1.15,
        },
        h2: { // Level 1 Heading
            fontSize: "16",              // distinct from body
            fontFamily: "Times New Roman",
            bold: true,
            alignment: "start",          // EN level-1 headings usually left-aligned
            spaceBefore: 24,
            spaceAfter: 12,
            lineSpacing: 1.15,
        },
        h3: { // Level 2 Heading
            fontSize: "14",
            fontFamily: "Times New Roman",
            bold: true,
            alignment: "start",
            spaceBefore: 18,
            spaceAfter: 8,
            lineSpacing: 1.15,
        },
        h4: { // Level 3 Heading
            fontSize: "12",
            fontFamily: "Times New Roman",
            bold: true,
            alignment: "start",
            spaceBefore: 12,
            spaceAfter: 6,
            lineSpacing: 1.15,
        },
        h5: { // Level 4 Heading
            fontSize: "12",
            fontFamily: "Times New Roman",
            bold: true,
            alignment: "start",
            spaceBefore: 8,
            spaceAfter: 4,
            lineSpacing: 1.15,
        },
        h6: { // Level 5 Heading
            fontSize: "11",
            fontFamily: "Times New Roman",
            bold: true,
            alignment: "start",
            spaceBefore: 6,
            spaceAfter: 2,
            lineSpacing: 1.15,
        },
    },

    paragraph: {
        fontSize: 11,
        fontFamily: "Times New Roman",
        color: "#000",
        alignment: 'start',
        spaceBefore: 0,
        spaceAfter: 6,
        lineSpacing: 1.15,
        firstLineIndent: 0,
    },
    numbering: {
        scheme: "none"
    },
    table: { theme: 'THREE_LINE', config: TABLE_PRESETS.THREE_LINE },
    page: { width: 215.9, height: 279.4, marginTop: 25.4, marginBottom: 25.4, marginLeft: 25.4, marginRight: 25.4 },
};

export const deDEConfig: WordStyleConfig = {
    headings: {
        h1: { fontSize: "18", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 22, spaceAfter: 12, lineSpacing: 1.15 },
        h2: { fontSize: "14", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 18, spaceAfter: 8, lineSpacing: 1.15 },
        h3: { fontSize: "13", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 14, spaceAfter: 6, lineSpacing: 1.15 },
        h4: { fontSize: "12", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 8, spaceAfter: 4, lineSpacing: 1.15 },
        h5: { fontSize: "12", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 6, spaceAfter: 2, lineSpacing: 1.15 },
        h6: { fontSize: "12", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 4, spaceAfter: 2, lineSpacing: 1.15 },
    },
    paragraph: {
        fontSize: 12,
        fontFamily: "Times New Roman",
        alignment: "start",
        spaceBefore: 0,
        spaceAfter: 4,
        lineSpacing: 1.15,
        firstLineIndent: 0,
    },
    numbering: { scheme: "none" },
    table: { theme: 'THREE_LINE', config: TABLE_PRESETS.THREE_LINE },
    page: { width: 210, height: 297, marginTop: 20, marginBottom: 20, marginLeft: 25, marginRight: 25 },
};

export const frFRConfig: WordStyleConfig = {
    headings: {
        h1: { fontSize: "18", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 24, spaceAfter: 12, lineSpacing: 1.3 },
        h2: { fontSize: "14", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 18, spaceAfter: 8, lineSpacing: 1.3 },
        h3: { fontSize: "13", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 14, spaceAfter: 6, lineSpacing: 1.3 },
        h4: { fontSize: "12", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 10, spaceAfter: 4, lineSpacing: 1.3 },
        h5: { fontSize: "12", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 8, spaceAfter: 4, lineSpacing: 1.3 },
        h6: { fontSize: "12", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 6, spaceAfter: 2, lineSpacing: 1.3 },
    },
    paragraph: {
        fontSize: 12,
        fontFamily: "Times New Roman",
        alignment: "start",
        spaceBefore: 0,
        spaceAfter: 6,
        lineSpacing: 1.3,
        firstLineIndent: 18,
    },
    numbering: { scheme: "none" },
    table: { theme: 'THREE_LINE', config: TABLE_PRESETS.THREE_LINE },
    page: { width: 210, height: 297, marginTop: 25, marginBottom: 25, marginLeft: 25, marginRight: 25 },
};

export const jaJPConfig: WordStyleConfig = {
    headings: {
        h1: { fontSize: "16", fontFamily: "MS Mincho", bold: true, alignment: "start", spaceBefore: 30, spaceAfter: 14, lineSpacing: 1.5 },
        h2: { fontSize: "13", fontFamily: "MS Mincho", bold: true, alignment: "start", spaceBefore: 20, spaceAfter: 10, lineSpacing: 1.5 },
        h3: { fontSize: "12", fontFamily: "MS Mincho", bold: true, alignment: "start", spaceBefore: 12, spaceAfter: 8, lineSpacing: 1.5 },
        h4: { fontSize: "11", fontFamily: "MS Mincho", bold: true, alignment: "start", spaceBefore: 12, spaceAfter: 6, lineSpacing: 1.5 },
        h5: { fontSize: "11", fontFamily: "MS Mincho", bold: true, alignment: "start", spaceBefore: 8, spaceAfter: 4, lineSpacing: 1.5 },
        h6: { fontSize: "11", fontFamily: "MS Mincho", bold: true, alignment: "start", spaceBefore: 6, spaceAfter: 2, lineSpacing: 1.5 },
    },
    paragraph: {
        fontSize: 11,
        fontFamily: "Meiryo",
        alignment: "start",
        spaceBefore: 0,
        spaceAfter: 6,
        lineSpacing: 1.5,
        firstLineIndent: 0,
    },
    numbering: { scheme: "none" },
    table: { theme: 'MINIMAL', config: TABLE_PRESETS.MINIMAL },
    page: { width: 210, height: 297, marginTop: 25, marginBottom: 20, marginLeft: 20, marginRight: 20 },
};

export const koKRConfig: WordStyleConfig = {
    headings: {
        h1: { fontSize: "16", fontFamily: "Malgun Gothic", bold: true, alignment: "start", spaceBefore: 28, spaceAfter: 14, lineSpacing: 1.5 },
        h2: { fontSize: "13", fontFamily: "Malgun Gothic", bold: true, alignment: "start", spaceBefore: 20, spaceAfter: 10, lineSpacing: 1.5 },
        h3: { fontSize: "12", fontFamily: "Malgun Gothic", bold: true, alignment: "start", spaceBefore: 14, spaceAfter: 6, lineSpacing: 1.5 },
        h4: { fontSize: "11", fontFamily: "Malgun Gothic", bold: true, alignment: "start", spaceBefore: 12, spaceAfter: 6, lineSpacing: 1.5 },
        h5: { fontSize: "11", fontFamily: "Malgun Gothic", bold: true, alignment: "start", spaceBefore: 8, spaceAfter: 4, lineSpacing: 1.5 },
        h6: { fontSize: "11", fontFamily: "Malgun Gothic", bold: true, alignment: "start", spaceBefore: 6, spaceAfter: 2, lineSpacing: 1.5 },
    },
    paragraph: {
        fontSize: 11,
        fontFamily: "Malgun Gothic",
        alignment: "start",
        spaceBefore: 4,
        spaceAfter: 6,
        lineSpacing: 1.6,
        firstLineIndent: 0,
    },
    numbering: { scheme: "korean-standard" },
    table: { theme: 'THREE_LINE', config: TABLE_PRESETS.THREE_LINE },
    page: { width: 210, height: 297, marginTop: 25, marginBottom: 25, marginLeft: 25, marginRight: 25 },
};

export const viVNConfig: WordStyleConfig = {
    headings: {
        h1: { fontSize: "18", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 24, spaceAfter: 12, lineSpacing: 1.3 },
        h2: { fontSize: "14", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 20, spaceAfter: 8, lineSpacing: 1.3 },
        h3: { fontSize: "13", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 14, spaceAfter: 6, lineSpacing: 1.3 },
        h4: { fontSize: "12", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 12, spaceAfter: 6, lineSpacing: 1.3 },
        h5: { fontSize: "12", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 8, spaceAfter: 4, lineSpacing: 1.3 },
        h6: { fontSize: "12", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 6, spaceAfter: 2, lineSpacing: 1.3 },
    },
    paragraph: {
        fontSize: 12,
        fontFamily: "Times New Roman",
        alignment: "start",
        spaceBefore: 0,
        spaceAfter: 6,
        lineSpacing: 1.3,
        firstLineIndent: 12,
    },
    numbering: { scheme: "none" },
    table: { theme: 'THREE_LINE', config: TABLE_PRESETS.THREE_LINE },
    page: { width: 210, height: 297, marginTop: 25, marginBottom: 25, marginLeft: 25, marginRight: 25 },
};

export const ruRUConfig: WordStyleConfig = {
    headings: {
        h1: { fontSize: "18", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 24, spaceAfter: 12, lineSpacing: 1.5 },
        h2: { fontSize: "16", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 18, spaceAfter: 8, lineSpacing: 1.5 },
        h3: { fontSize: "14", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 14, spaceAfter: 6, lineSpacing: 1.5 },
        h4: { fontSize: "14", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 12, spaceAfter: 6, lineSpacing: 1.5 },
        h5: { fontSize: "14", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 8, spaceAfter: 4, lineSpacing: 1.5 },
        h6: { fontSize: "14", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 6, spaceAfter: 2, lineSpacing: 1.5 },
    },
    paragraph: {
        fontSize: 14,
        fontFamily: "Times New Roman",
        alignment: "start",
        spaceBefore: 0,
        spaceAfter: 6,
        lineSpacing: 1.5,
        firstLineIndent: 18, // GOST-style first-line indent
    },
    numbering: { scheme: "none" },
    table: { theme: 'THREE_LINE', config: TABLE_PRESETS.THREE_LINE },
    page: {
        width: 210, height: 297,
        marginTop: 25, marginBottom: 25, marginLeft: 30, marginRight: 15 // GOST: wider left margin
    },
};

export const arSAConfig: WordStyleConfig = {
    headings: {
        h1: { fontSize: "22", fontFamily: "Amiri", bold: true, alignment: "end", spaceBefore: 28, spaceAfter: 12, lineSpacing: 1.6 },
        h2: { fontSize: "18", fontFamily: "Amiri", bold: true, alignment: "end", spaceBefore: 20, spaceAfter: 8, lineSpacing: 1.6 },
        h3: { fontSize: "16", fontFamily: "Amiri", bold: true, alignment: "end", spaceBefore: 14, spaceAfter: 6, lineSpacing: 1.6 },
        h4: { fontSize: "14", fontFamily: "Amiri", bold: true, alignment: "end", spaceBefore: 12, spaceAfter: 6, lineSpacing: 1.6 },
        h5: { fontSize: "14", fontFamily: "Amiri", bold: true, alignment: "end", spaceBefore: 8, spaceAfter: 4, lineSpacing: 1.6 },
        h6: { fontSize: "14", fontFamily: "Amiri", bold: true, alignment: "end", spaceBefore: 6, spaceAfter: 2, lineSpacing: 1.6 },
    },
    paragraph: {
        fontSize: 12,
        fontFamily: "Amiri",
        alignment: "both",
        spaceBefore: 0,
        spaceAfter: 6,
        lineSpacing: 1.6,
        firstLineIndent: 0,
        direction: "rtl",
    },
    numbering: { scheme: "none" },
    table: { theme: 'THREE_LINE', config: TABLE_PRESETS.THREE_LINE },
    page: {
        width: 210, height: 297,
        marginTop: 25, marginBottom: 25, marginLeft: 20, marginRight: 20,
    },
};

export const esESConfig: WordStyleConfig = {
    headings: {
        h1: { fontSize: "18", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 24, spaceAfter: 12, lineSpacing: 1.3 },
        h2: { fontSize: "14", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 18, spaceAfter: 8, lineSpacing: 1.3 },
        h3: { fontSize: "13", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 14, spaceAfter: 6, lineSpacing: 1.3 },
        h4: { fontSize: "12", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 12, spaceAfter: 6, lineSpacing: 1.3 },
        h5: { fontSize: "12", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 8, spaceAfter: 4, lineSpacing: 1.3 },
        h6: { fontSize: "12", fontFamily: "Times New Roman", bold: true, alignment: "start", spaceBefore: 6, spaceAfter: 2, lineSpacing: 1.3 },
    },
    paragraph: {
        fontSize: 12,
        fontFamily: "Times New Roman",
        alignment: "start",
        spaceBefore: 0,
        spaceAfter: 8, // slightly larger paragraph spacing (ES)
        lineSpacing: 1.3,
        firstLineIndent: 12,
    },
    numbering: { scheme: "none" },
    table: { theme: 'THREE_LINE', config: TABLE_PRESETS.THREE_LINE },
    page: {
        width: 210, height: 297,
        marginTop: 25, marginBottom: 25, marginLeft: 25, marginRight: 25
    },
};

export const zhTWConfig: WordStyleConfig = {
    headings: {
        h1: {
            fontSize: "28",
            fontFamily: "DFKai-SB", // BiauKai / standard Kai (MS Office)
            bold: true,
            alignment: "start",
            spaceBefore: 30,
            spaceAfter: 18,
            lineSpacing: 1.5,
        },
        h2: {
            fontSize: "16",
            fontFamily: "DFKai-SB",
            bold: true,
            alignment: "start",
            spaceBefore: 24,
            spaceAfter: 12,
            lineSpacing: 1.5,
        },
        h3: {
            fontSize: "14",
            fontFamily: "DFKai-SB",
            bold: true,
            alignment: "start",
            spaceBefore: 18,
            spaceAfter: 10,
            lineSpacing: 1.5,
        },
        h4: {
            fontSize: "12",
            fontFamily: "DFKai-SB",
            bold: true,
            alignment: "start",
            spaceBefore: 14,
            spaceAfter: 8,
            lineSpacing: 1.5,
        },
        h5: {
            fontSize: "12",
            fontFamily: "DFKai-SB",
            bold: true,
            alignment: "start",
            spaceBefore: 10,
            spaceAfter: 6,
            lineSpacing: 1.5,
        },
        h6: {
            fontSize: "12",
            fontFamily: "DFKai-SB",
            bold: true,
            alignment: "start",
            spaceBefore: 8,
            spaceAfter: 4,
            lineSpacing: 1.5,
        },
    },
    paragraph: {
        fontSize: 12,
        fontFamily: "MingLiU",
        color: "#000000",
        alignment: "start",
        spaceBefore: 0,
        spaceAfter: 6,
        lineSpacing: 1.5,
        firstLineIndent: 24,    // ~2 characters
    },
    numbering: {
        scheme: "none",
    },
    table: {
        theme: 'THREE_LINE',
    },
    page: {
        width: 210,
        height: 297,
        marginTop: 25.4,
        marginBottom: 25.4,
        marginLeft: 30,   // slightly wider left margin (Chinese layout)
        marginRight: 25.4,
    },
};

export const noneConfig: WordStyleConfig = {
    headings: {
        h1: { fontSize: "18", fontFamily: "Cambria", bold: true, alignment: "start", spaceBefore: 18, spaceAfter: 8, lineSpacing: 1.15 },
        h2: { fontSize: "16", fontFamily: "Cambria", bold: true, alignment: "start", spaceBefore: 12, spaceAfter: 6, lineSpacing: 1.15 },
        h3: { fontSize: "14", fontFamily: "Cambria", bold: true, alignment: "start", spaceBefore: 10, spaceAfter: 6, lineSpacing: 1.15 },
        h4: { fontSize: "12", fontFamily: "Cambria", bold: true, alignment: "start", spaceBefore: 8, spaceAfter: 4, lineSpacing: 1.15 },
        h5: { fontSize: "12", fontFamily: "Cambria", bold: true, alignment: "start", spaceBefore: 6, spaceAfter: 2, lineSpacing: 1.15 },
        h6: { fontSize: "12", fontFamily: "Cambria", bold: true, alignment: "start", spaceBefore: 6, spaceAfter: 2, lineSpacing: 1.15 },
    },
    paragraph: {
        fontSize: 12,
        fontFamily: "Calibri",
        color: "#000",
        alignment: "start",
        spaceBefore: 0,
        spaceAfter: 6,
        lineSpacing: 1.15,
        firstLineIndent: 0,
    },
    numbering: {
        scheme: "none"
    },
    table: { theme: 'THREE_LINE' },
    page: { width: 215.9, height: 279.4, marginTop: 25.4, marginBottom: 25.4, marginLeft: 25.4, marginRight: 25.4 },
};


export const styleConfig: { [x: string]: WordStyleConfig } = {
    'zh-CN': defaultConfig,
    'zh-TW': zhTWConfig,
    vi: viVNConfig,
    ru: ruRUConfig,
    ar: arSAConfig,
    es: esESConfig,
    ja: jaJPConfig,
    ko: koKRConfig,
    "en-US": enUSConfig,
    de: deDEConfig,
    fr: frFRConfig,
    none: noneConfig,
}

export const headingLevelNames: Record<string, string> = {
    h1: "Heading 1",
    h2: "Heading 2",
    h3: "Heading 3",
    h4: "Heading 4",
    h5: "Heading 5",
    h6: "Heading 6",
}

export const getStyleConfig = (lang: string): WordStyleConfig => {
    // return styleConfig[lang] || defaultConfig
    let config = styleConfig[lang] || noneConfig;
    const style = window.localStorage.getItem(WORD_STYLE_CONFIG_KEY);

    try {
        if (style) {
            config = { ...config, ...JSON.parse(style) };
        }
    } catch (e) {
        console.error(e);
    }

    const scheme = config.numbering?.scheme || "none";
    const numberingConfig = numberingPresets.find(p => p.scheme == scheme)
    return {
        ...config,
        numbering: {
            scheme,
            config: numberingConfig.config
        },
        table: {
            theme: config.table?.theme || 'THREE_LINE',
            config: TABLE_PRESETS[config.table?.theme || 'THREE_LINE']
        }
    };
}