/**
 * 表格样式配置接口
 */
export interface TableStyle {
    /** 样式名称 */
    name: string;

    /** 边框配置 */
    borders: {
        /** 表格外边框 */
        outer?: BorderStyle;
        /** 表头顶部边框 */
        headerTop?: BorderStyle;
        /** 表头底部边框 */
        headerBottom?: BorderStyle;
        /** 表格底部边框 */
        tableBottom?: BorderStyle;
        /** 行间边框 */
        innerHorizontal?: BorderStyle;
        /** 列间边框 */
        innerVertical?: BorderStyle;
    };

    /** 单元格配置 */
    cells: {
        /** 表头单元格 */
        header?: CellStyle;
        /** 数据行单元格（支持隔行变色） */
        dataRows?: {
            odd?: CellStyle;   // 奇数行
            even?: CellStyle;  // 偶数行
            default?: CellStyle; // 默认样式
        };
        /** 页脚单元格 */
        footer?: CellStyle;
    };

    /** 对齐方式配置 */
    alignment?: {
        /** 是否根据内容类型自动对齐 */
        autoAlign?: boolean;
        /** 表头对齐方式 */
        header?: 'left' | 'center' | 'right';
        /** 数据行默认对齐方式 */
        data?: 'left' | 'center' | 'right';
    };

    /** 单元格内边距 */
    cellMargin?: {
        top?: number;    // twips
        bottom?: number;
        left?: number;
        right?: number;
    };
}

/**
 * 边框样式
 */
export interface BorderStyle {
    /** 边框类型: single(单线), double(双线), nil(无边框) */
    type: 'single' | 'double' | 'nil' | 'thick';
    /** 边框宽度 (eighths of a point, 1/8磅) */
    size?: number;
    /** 边框颜色 (十六进制) */
    color?: string;
    /** 边框间距 */
    space?: number;
}

/**
 * 单元格样式
 */
export interface CellStyle {
    /** 背景色 */
    backgroundColor?: string;
    /** 文字颜色 */
    fontColor?: string;
    /** 是否加粗 */
    bold?: boolean;
    /** 垂直对齐方式 */
    verticalAlign?: 'top' | 'center' | 'bottom';
}

/**
 * 预设表格样式
 */
export const TABLE_PRESETS1: Record<string, TableStyle> = {
    // 三线表样式
    THREE_LINE: {
        name: 'THREE-LINE TABLE',
        borders: {
            headerTop: { type: 'single', size: 12, color: '000000' },      // 表格顶部粗线
            headerBottom: { type: 'single', size: 6, color: '000000' },    // 表头底部细线
            tableBottom: { type: 'single', size: 12, color: '000000' },    // 表格底部粗线
            innerHorizontal: { type: 'nil' },                              // 无行间线
            innerVertical: { type: 'nil' },                                // 无列间线
        },
        cells: {
            header: {
                backgroundColor: '',
                fontColor: '000000',
                bold: true,
                verticalAlign: 'center',
            },
            dataRows: {
                default: {
                    backgroundColor: '',
                    fontColor: '000000',
                    verticalAlign: 'center',
                },
            },
        },
        alignment: {
            autoAlign: true,
            header: 'center',
        },
        cellMargin: {
            top: 100,
            bottom: 100,
            left: 100,
            right: 100,
        },
    },

    // 全边框样式
    GRID: {
        name: 'GRID TABLE',
        borders: {
            outer: { type: 'single', size: 6, color: '000000' },
            headerTop: { type: 'single', size: 6, color: '000000' },
            headerBottom: { type: 'single', size: 6, color: '000000' },
            tableBottom: { type: 'single', size: 6, color: '000000' },
            innerHorizontal: { type: 'single', size: 4, color: '000000' },
            innerVertical: { type: 'single', size: 4, color: '000000' },
        },
        cells: {
            header: {
                backgroundColor: 'D9D9D9',
                fontColor: '000000',
                bold: true,
                verticalAlign: 'center',
            },
            dataRows: {
                default: {
                    backgroundColor: 'FFFFFF',
                    fontColor: '000000',
                    verticalAlign: 'center',
                },
            },
        },
        alignment: {
            autoAlign: true,
            header: 'center',
        },
        cellMargin: {
            top: 80,
            bottom: 80,
            left: 80,
            right: 80,
        },
    },

    // 斑马纹样式
    STRIPED: {
        name: 'STRIPED TABLE',
        borders: {
            headerTop: { type: 'single', size: 6, color: '000000' },
            headerBottom: { type: 'single', size: 6, color: '000000' },
            tableBottom: { type: 'single', size: 6, color: '000000' },
            innerHorizontal: { type: 'nil' },
            innerVertical: { type: 'nil' },
        },
        cells: {
            header: {
                backgroundColor: '4472C4',
                fontColor: 'FFFFFF',
                bold: true,
                verticalAlign: 'center',
            },
            dataRows: {
                odd: {
                    backgroundColor: 'FFFFFF',
                    fontColor: '000000',
                    verticalAlign: 'center',
                },
                even: {
                    backgroundColor: 'D9E2F3',
                    fontColor: '000000',
                    verticalAlign: 'center',
                },
            },
        },
        alignment: {
            autoAlign: true,
            header: 'center',
        },
        cellMargin: {
            top: 100,
            bottom: 100,
            left: 100,
            right: 100,
        },
    },

    // 简约样式
    MINIMAL: {
        name: 'MINIMAL TABLE',
        borders: {
            headerBottom: { type: 'single', size: 6, color: '000000' },
            tableBottom: { type: 'single', size: 6, color: '000000' },
            innerHorizontal: { type: 'nil' },
            innerVertical: { type: 'nil' },
        },
        cells: {
            header: {
                backgroundColor: 'FFFFFF',
                fontColor: '000000',
                bold: true,
                verticalAlign: 'center',
            },
            dataRows: {
                default: {
                    backgroundColor: 'FFFFFF',
                    fontColor: '000000',
                    verticalAlign: 'center',
                },
            },
        },
        alignment: {
            autoAlign: true,
            header: 'left',
        },
        cellMargin: {
            top: 100,
            bottom: 100,
            left: 50,
            right: 50,
        },
    },
};

export const TABLE_PRESETS: Record<string, TableStyle> = {
    THREE_LINE: {
        name: 'THREE-LINE TABLE',
        borders: {
            headerTop: { type: 'single', size: 12, color: '000000' },
            headerBottom: { type: 'single', size: 6, color: '000000' },
            tableBottom: { type: 'single', size: 12, color: '000000' },
            innerHorizontal: { type: 'nil' },
            innerVertical: { type: 'nil' },
        },
        cells: {
            header: {
                backgroundColor: '',
                fontColor: '000000',
                bold: true,
            },
            dataRows: {
                default: {
                    backgroundColor: '',
                    fontColor: '000000',
                },
            },
        },
    },
    GRID: {
        name: 'GRID TABLE',
        borders: {
            outer: { type: 'single', size: 6, color: '000000' },
            headerTop: { type: 'single', size: 6, color: '000000' },
            headerBottom: { type: 'single', size: 6, color: '000000' },
            tableBottom: { type: 'single', size: 6, color: '000000' },
            innerHorizontal: { type: 'single', size: 4, color: '000000' },
            innerVertical: { type: 'single', size: 4, color: '000000' },
        },
        cells: {
            header: {
                backgroundColor: 'D9D9D9',
                fontColor: '000000',
                bold: true,
            },
            dataRows: {
                default: {
                    backgroundColor: 'FFFFFF',
                    fontColor: '000000',
                },
            },
        },
    },
    STRIPED: {
        name: 'STRIPED TABLE',
        borders: {
            headerTop: { type: 'single', size: 6, color: '000000' },
            headerBottom: { type: 'single', size: 6, color: '000000' },
            tableBottom: { type: 'single', size: 6, color: '000000' },
            innerHorizontal: { type: 'nil' },
            innerVertical: { type: 'nil' },
        },
        cells: {
            header: {
                backgroundColor: '4472C4',
                fontColor: 'FFFFFF',
                bold: true,
            },
            dataRows: {
                odd: {
                    backgroundColor: 'FFFFFF',
                    fontColor: '000000',
                },
                even: {
                    backgroundColor: 'D9E2F3',
                    fontColor: '000000',
                },
            },
        },
    },
    MINIMAL: {
        name: 'MINIMAL TABLE',
        borders: {
            headerBottom: { type: 'single', size: 6, color: '000000' },
            tableBottom: { type: 'single', size: 6, color: '000000' },
            innerHorizontal: { type: 'nil' },
            innerVertical: { type: 'nil' },
        },
        cells: {
            header: {
                backgroundColor: 'FFFFFF',
                fontColor: '000000',
                bold: true,
            },
            dataRows: {
                default: {
                    backgroundColor: 'FFFFFF',
                    fontColor: '000000',
                },
            },
        },
    },
    PROFESSIONAL: {
        name: 'PROFESSIONAL BUSINESS',
        borders: {
            headerTop: { type: 'single', size: 8, color: '2C3E50' },
            headerBottom: { type: 'single', size: 8, color: '2C3E50' },
            tableBottom: { type: 'single', size: 6, color: '95A5A6' },
            innerHorizontal: { type: 'single', size: 4, color: 'BDC3C7' },
            innerVertical: { type: 'nil' },
        },
        cells: {
            header: {
                backgroundColor: '34495E',
                fontColor: 'FFFFFF',
                bold: true,
            },
            dataRows: {
                default: {
                    backgroundColor: 'FFFFFF',
                    fontColor: '2C3E50',
                },
            },
        },
    },
    COLORFUL: {
        name: 'COLORFUL TABLE',
        borders: {
            headerTop: { type: 'single', size: 8, color: '00BCD4' },
            headerBottom: { type: 'single', size: 6, color: '00BCD4' },
            tableBottom: { type: 'single', size: 6, color: '00BCD4' },
            innerHorizontal: { type: 'single', size: 4, color: 'E0F7FA' },
            innerVertical: { type: 'single', size: 4, color: 'E0F7FA' },
        },
        cells: {
            header: {
                backgroundColor: '00BCD4',
                fontColor: 'FFFFFF',
                bold: true,
            },
            dataRows: {
                odd: {
                    backgroundColor: 'FFFFFF',
                    fontColor: '263238',
                },
                even: {
                    backgroundColor: 'E0F7FA',
                    fontColor: '263238',
                },
            },
        },
    },
    ELEGANT: {
        name: 'ELEGANT STYLE',
        borders: {
            outer: { type: 'single', size: 6, color: 'D4AF37' },
            headerTop: { type: 'single', size: 6, color: 'D4AF37' },
            headerBottom: { type: 'double', size: 8, color: 'D4AF37' },
            tableBottom: { type: 'single', size: 6, color: 'D4AF37' },
            innerHorizontal: { type: 'nil' },
            innerVertical: { type: 'nil' },
        },
        cells: {
            header: {
                backgroundColor: 'FFF8DC',
                fontColor: '8B4513',
                bold: true,
            },
            dataRows: {
                default: {
                    backgroundColor: 'FFFEF0',
                    fontColor: '333333',
                },
            },
        },
    },
    MODERN_BLUE: {
        name: 'MODERN BLUE',
        borders: {
            headerTop: { type: 'single', size: 10, color: '1E88E5' },
            headerBottom: { type: 'single', size: 6, color: '1E88E5' },
            tableBottom: { type: 'single', size: 6, color: '90CAF9' },
            innerHorizontal: { type: 'single', size: 3, color: 'E3F2FD' },
            innerVertical: { type: 'nil' },
        },
        cells: {
            header: {
                backgroundColor: '1E88E5',
                fontColor: 'FFFFFF',
                bold: true,
            },
            dataRows: {
                odd: {
                    backgroundColor: 'FFFFFF',
                    fontColor: '424242',
                },
                even: {
                    backgroundColor: 'F5F5F5',
                    fontColor: '424242',
                },
            },
        },
    },
    GREEN_NATURE: {
        name: 'FRESH GREEN',
        borders: {
            headerTop: { type: 'single', size: 8, color: '43A047' },
            headerBottom: { type: 'single', size: 8, color: '43A047' },
            tableBottom: { type: 'single', size: 6, color: '81C784' },
            innerHorizontal: { type: 'nil' },
            innerVertical: { type: 'nil' },
        },
        cells: {
            header: {
                backgroundColor: '66BB6A',
                fontColor: 'FFFFFF',
                bold: true,
            },
            dataRows: {
                odd: {
                    backgroundColor: 'FFFFFF',
                    fontColor: '2E7D32',
                },
                even: {
                    backgroundColor: 'E8F5E9',
                    fontColor: '2E7D32',
                },
            },
        },
    },
    COMPACT: {
        name: 'COMPACT TABLE',
        borders: {
            outer: { type: 'single', size: 6, color: '607D8B' },
            headerTop: { type: 'single', size: 6, color: '607D8B' },
            headerBottom: { type: 'single', size: 6, color: '607D8B' },
            tableBottom: { type: 'single', size: 6, color: '607D8B' },
            innerHorizontal: { type: 'single', size: 4, color: 'CFD8DC' },
            innerVertical: { type: 'single', size: 4, color: 'CFD8DC' },
        },
        cells: {
            header: {
                backgroundColor: 'ECEFF1',
                fontColor: '37474F',
                bold: true,
            },
            dataRows: {
                default: {
                    backgroundColor: 'FFFFFF',
                    fontColor: '546E7A',
                },
            },
        },
    },
    // DOUBLE_LINE: {
    //     name: 'DOUBLE LINE TABLE',
    //     borders: {
    //         headerTop: { type: 'double', size: 10, color: '000000' },
    //         headerBottom: { type: 'double', size: 8, color: '000000' },
    //         tableBottom: { type: 'double', size: 10, color: '000000' },
    //         innerHorizontal: { type: 'nil' },
    //         innerVertical: { type: 'nil' },
    //     },
    //     cells: {
    //         header: {
    //             backgroundColor: 'FFFFFF',
    //             fontColor: '000000',
    //             bold: true,
    //         },
    //         dataRows: {
    //             default: {
    //                 backgroundColor: 'FFFFFF',
    //                 fontColor: '000000',
    //             },
    //         },
    //     },
    // },
    GRADIENT_PURPLE: {
        name: 'GRADIENT VIOLET',
        borders: {
            headerTop: { type: 'single', size: 8, color: '7B1FA2' },
            headerBottom: { type: 'single', size: 6, color: '9C27B0' },
            tableBottom: { type: 'single', size: 6, color: 'BA68C8' },
            innerHorizontal: { type: 'single', size: 3, color: 'F3E5F5' },
            innerVertical: { type: 'nil' },
        },
        cells: {
            header: {
                backgroundColor: '8E24AA',
                fontColor: 'FFFFFF',
                bold: true,
            },
            dataRows: {
                odd: {
                    backgroundColor: 'FFFFFF',
                    fontColor: '4A148C',
                },
                even: {
                    backgroundColor: 'F3E5F5',
                    fontColor: '4A148C',
                },
            },
        },
    },
};