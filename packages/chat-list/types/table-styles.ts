/**
 * Table style configuration
 */
export interface TableStyle {
    /** Style name */
    name: string;

    /** Border settings */
    borders: {
        /** Outer table border */
        outer?: BorderStyle;
        /** Header top border */
        headerTop?: BorderStyle;
        /** Header bottom border */
        headerBottom?: BorderStyle;
        /** Table bottom border */
        tableBottom?: BorderStyle;
        /** Horizontal inner borders */
        innerHorizontal?: BorderStyle;
        /** Vertical inner borders */
        innerVertical?: BorderStyle;
    };

    /** Cell settings */
    cells: {
        /** Header cells */
        header?: CellStyle;
        /** Data rows (supports zebra striping) */
        dataRows?: {
            odd?: CellStyle;   // odd rows
            even?: CellStyle;  // even rows
            default?: CellStyle; // default row style
        };
        /** Footer cells */
        footer?: CellStyle;
    };

    /** Alignment settings */
    alignment?: {
        /** Auto-align by content type */
        autoAlign?: boolean;
        /** Header alignment */
        header?: 'left' | 'center' | 'right';
        /** Default data-row alignment */
        data?: 'left' | 'center' | 'right';
    };

    /** Cell padding */
    cellMargin?: {
        top?: number;    // twips
        bottom?: number;
        left?: number;
        right?: number;
    };
}

/**
 * Border style
 */
export interface BorderStyle {
    /** Border type: single, double, nil (none) */
    type: 'single' | 'double' | 'nil' | 'thick';
    /** Width in eighths of a point (1/8 pt) */
    size?: number;
    /** Color (hex) */
    color?: string;
    /** Border spacing */
    space?: number;
}

/**
 * Cell style
 */
export interface CellStyle {
    /** Background color */
    backgroundColor?: string;
    /** Font color */
    fontColor?: string;
    /** Bold */
    bold?: boolean;
    /** Vertical alignment */
    verticalAlign?: 'top' | 'center' | 'bottom';
}

/**
 * Built-in table presets
 */
export const TABLE_PRESETS1: Record<string, TableStyle> = {
    // Three-line table
    THREE_LINE: {
        name: 'THREE-LINE TABLE',
        borders: {
            headerTop: { type: 'single', size: 12, color: '000000' },      // thick top rule
            headerBottom: { type: 'single', size: 6, color: '000000' },    // thin header bottom
            tableBottom: { type: 'single', size: 12, color: '000000' },    // thick bottom rule
            innerHorizontal: { type: 'nil' },                              // no row rules
            innerVertical: { type: 'nil' },                                // no column rules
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

    // Full grid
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

    // Zebra striping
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

    // Minimal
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