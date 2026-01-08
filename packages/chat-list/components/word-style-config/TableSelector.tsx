import React from 'react';
import { TABLE_PRESETS } from 'chat-list/types/table-styles';

export const TABLE_PRESETS1 = {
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
  DOUBLE_LINE: {
    name: 'DOUBLE LINE TABLE',
    borders: {
      headerTop: { type: 'double', size: 10, color: '000000' },
      headerBottom: { type: 'double', size: 8, color: '000000' },
      tableBottom: { type: 'double', size: 10, color: '000000' },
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

// 示例数据
const sampleData = {
  headers: ['Col1', 'Col2', 'Col3'],
  rows: [
    ['A', '100', 'X'],
    ['B', '85', 'Y'],
    ['C', '92', 'Z'],
  ],
};

export const TableStyleSelector = ({ value = 'THREE_LINE', onChange, presets = TABLE_PRESETS }) => {
  const handleSelect = (key) => {
    if (onChange) {
      onChange(key, presets[key]);
    }
  };

  return (
    <div style={{ padding: '0', backgroundColor: '#fff', minHeight: '100vh' }}>
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '24px'
      }}>
        {Object.entries(presets).map(([key, preset]) => (
          <StylePreviewCard
            key={key}
            styleKey={key}
            preset={preset}
            isSelected={value === key}
            onSelect={handleSelect}
          />
        ))}
      </div>
    </div>
  );
};

const StylePreviewCard = ({ styleKey, preset, isSelected, onSelect }) => {
  const getBorderStyle = (border) => {
    if (!border || border.type === 'nil') return 'none';

    // 对于double类型，使用固定的3px宽度以确保双线效果可见
    const width = border.type === 'double'
      ? '3px'
      : (border.size ? `${border.size / 8}px` : '1px');
    const color = border.color ? `#${border.color}` : '#000000';
    const type = border.type === 'double' ? 'double' : 'solid';

    return `${width} ${type} ${color}`;
  };

  const getHeaderStyle = () => {
    const header = preset.cells.header;
    return {
      backgroundColor: header?.backgroundColor ? `#${header.backgroundColor}` : '#FFFFFF',
      color: header?.fontColor ? `#${header.fontColor}` : '#000000',
      fontWeight: header?.bold ? 'bold' : 'normal',
      borderTop: getBorderStyle(preset.borders.headerTop || preset.borders.outer),
      borderBottom: getBorderStyle(preset.borders.headerBottom),
      borderLeft: preset.borders.innerVertical ? getBorderStyle(preset.borders.innerVertical) :
        getBorderStyle(preset.borders.outer),
      borderRight: preset.borders.innerVertical ? getBorderStyle(preset.borders.innerVertical) :
        getBorderStyle(preset.borders.outer),
    };
  };

  const getDataCellStyle = (rowIndex) => {
    const dataRows = preset.cells.dataRows;
    let cellStyle;

    if (dataRows?.odd && dataRows?.even) {
      cellStyle = rowIndex % 2 === 0 ? dataRows.odd : dataRows.even;
    } else {
      cellStyle = dataRows?.default;
    }

    const isLastRow = rowIndex === sampleData.rows.length - 1;

    return {
      backgroundColor: cellStyle?.backgroundColor ? `#${cellStyle.backgroundColor}` : '#FFFFFF',
      color: cellStyle?.fontColor ? `#${cellStyle.fontColor}` : '#000000',
      fontWeight: cellStyle?.bold ? 'bold' : 'normal',
      borderBottom: isLastRow
        ? getBorderStyle(preset.borders.tableBottom)
        : getBorderStyle(preset.borders.innerHorizontal),
      borderLeft: preset.borders.innerVertical ? getBorderStyle(preset.borders.innerVertical) :
        getBorderStyle(preset.borders.outer),
      borderRight: preset.borders.innerVertical ? getBorderStyle(preset.borders.innerVertical) :
        getBorderStyle(preset.borders.outer),
    };
  };

  const cardStyle = {
    backgroundColor: 'white',
    borderRadius: '8px',
    padding: '20px',
    cursor: 'pointer',
    border: isSelected ? '3px solid #3b82f6' : '2px solid #e5e7eb',
    boxShadow: isSelected ? '0 4px 12px rgba(59, 130, 246, 0.3)' : '0 1px 3px rgba(0, 0, 0, 0.1)',
    transition: 'all 0.2s ease',
    position: 'relative',
  };

  return (
    <div
      style={cardStyle}
      onClick={() => onSelect(styleKey)}
      onMouseEnter={(e) => {
        if (!isSelected) {
          e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.15)';
          e.currentTarget.style.transform = 'translateY(-2px)';
        }
      }}
      onMouseLeave={(e) => {
        if (!isSelected) {
          e.currentTarget.style.boxShadow = '0 1px 3px rgba(0, 0, 0, 0.1)';
          e.currentTarget.style.transform = 'translateY(0)';
        }
      }}
    >
      {isSelected && (
        <div style={{
          position: 'absolute',
          top: '12px',
          right: '12px',
          width: '24px',
          height: '24px',
          borderRadius: '50%',
          backgroundColor: '#3b82f6',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'white',
          fontSize: '14px',
          fontWeight: 'bold',
        }}>
          ✓
        </div>
      )}

      <h3 style={{
        fontSize: '18px',
        fontWeight: '600',
        marginBottom: '16px',
        color: '#111827'
      }}>
        {preset.name}
      </h3>

      <div style={{
        overflowX: 'auto',
        border: getBorderStyle(preset.borders.outer),
        borderRadius: '4px',
      }}>
        <table style={{
          width: '100%',
          borderCollapse: 'collapse',
          fontSize: '13px',
        }}>
          <thead>
            <tr>
              {sampleData.headers.map((header, idx) => (
                <th
                  key={idx}
                  style={{
                    ...getHeaderStyle(),
                    padding: '8px 12px',
                    textAlign: 'center',
                    borderLeft: idx === 0 ? 'none' : undefined,
                    borderRight: idx === sampleData.headers.length - 1 ? 'none' : undefined,
                  }}
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sampleData.rows.map((row, rowIdx) => (
              <tr key={rowIdx}>
                {row.map((cell, cellIdx) => (
                  <td
                    key={cellIdx}
                    style={{
                      ...getDataCellStyle(rowIdx),
                      padding: '8px 12px',
                      textAlign: 'left',
                      borderLeft: cellIdx === 0 ? 'none' : undefined,
                      borderRight: cellIdx === row.length - 1 ? 'none' : undefined,
                    }}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
