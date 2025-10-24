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
export const TABLE_PRESETS: Record<string, TableStyle> = {
    // 三线表样式
    THREE_LINE: {
        name: '三线表',
        borders: {
            headerTop: { type: 'single', size: 12, color: '000000' },      // 表格顶部粗线
            headerBottom: { type: 'single', size: 6, color: '000000' },    // 表头底部细线
            tableBottom: { type: 'single', size: 12, color: '000000' },    // 表格底部粗线
            innerHorizontal: { type: 'nil' },                              // 无行间线
            innerVertical: { type: 'nil' },                                // 无列间线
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
        name: '网格表格',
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
        name: '斑马纹表格',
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
        name: '简约表格',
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
