import { ChatState, ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { BarChart3 } from 'lucide-react';
import { getProjectFileService } from 'chat-list/service/file';
import {
  normalizeProjectFilePath,
  readExcelChartDataFromProject,
  type ExcelChartDataSourceOptions,
} from 'chat-list/utils/excel-to-chart-data';
import {
  listWordChartKindIds,
  registerBuiltinWordChartKinds,
  validateWordChartInput,
  type WordChartDataInput,
} from 'chat-list/utils/word-chart';
import { DOC_TOOL_ANCHOR_DESC } from 'chat-list/config/doc-anchor-prompt';

registerBuiltinWordChartKinds();
const CHART_KINDS = listWordChartKindIds();

type SeriesArg = { name: string; values: number[]; x_values?: number[] };

async function resolveChartData(args: {
  chart_kind: string;
  title?: string;
  categories?: (string | number)[];
  series?: SeriesArg[];
  data_source?: ExcelChartDataSourceOptions;
}): Promise<{ data: WordChartDataInput; error?: string }> {
  const hasSource = args.data_source != null && String(args.data_source.file_path ?? '').trim() !== '';
  const hasInline = Array.isArray(args.series) && args.series.length > 0;

  if (hasSource && hasInline) {
    return {
      error:
        'Provide either data_source (Excel) or inline categories/series, not both. Omit categories and series when using data_source.',
    };
  }

  if (hasSource) {
    if (args.chart_kind === 'scatter') {
      return {
        error:
          'Scatter charts do not support data_source yet. Use inline series with x_values and values, or use column/line/pie with Excel.',
      };
    }
    try {
      const fs = getProjectFileService();
      const path = normalizeProjectFilePath(args.data_source!.file_path);
      const exists = await fs.exists(path);
      if (!exists) {
        return { error: `Project file not found: ${path}` };
      }
      const fromExcel = await readExcelChartDataFromProject((p) => fs.readBinary(p), {
        ...args.data_source!,
        file_path: path,
      });
      const data: WordChartDataInput = {
        ...fromExcel,
        title: args.title ?? fromExcel.title,
      };
      const validationError = validateWordChartInput(args.chart_kind, data);
      if (validationError) {
        return { error: validationError };
      }
      return { data };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return { error: `Failed to read Excel chart data: ${message}` };
    }
  }

  if (!args.series?.length) {
    return {
      error:
        'Missing chart data: pass series (and categories for column/line/pie), or data_source with file_path for a project Excel file.',
    };
  }

  const data: WordChartDataInput = {
    title: args.title,
    categories: args.categories,
    series: args.series,
  };
  const validationError = validateWordChartInput(args.chart_kind, data);
  if (validationError) {
    return { error: validationError };
  }
  return { data };
}

export const func = async ({
  anchor,
  position = 'after',
  chart_kind,
  title,
  categories,
  series,
  data_source,
  context: _context,
}: {
  anchor: string;
  position?: 'before' | 'after';
  chart_kind: string;
  title?: string;
  categories?: (string | number)[];
  series?: SeriesArg[];
  data_source?: ExcelChartDataSourceOptions;
  context: ChatState;
}) => {
  if (!docApi.executeCommands) {
    return { success: false, message: 'executeCommands API is not available on this platform' };
  }

  const resolved = await resolveChartData({
    chart_kind,
    title,
    categories,
    series,
    data_source,
  });
  if (resolved.error) {
    return { success: false, message: resolved.error };
  }

  const { data } = resolved;

  const result = await docApi.executeCommands([
    {
      action: 'insert_chart',
      anchor,
      position,
      chart_kind,
      title: data.title,
      categories: data.categories,
      series: data.series,
    },
  ]);

  if (result.success) {
    const sourceNote = data_source?.file_path
      ? `\n\nChart data loaded from project file: ${data_source.file_path}`
      : '';
    result.message =
      (result.message || '') +
      sourceNote +
      '\n\nIMPORTANT: The document anchors have changed. Call read_document or get_document_map before the next edit.';
  }
  return result;
};

const dataSourceSchema = {
  type: 'object',
  description:
    'Load chart data from a project Excel file (.xlsx/.xls). Mutually exclusive with categories/series. Wide layout: first header row, first column (or category_column) = categories, other numeric columns = series.',
  properties: {
    file_path: {
      type: 'string',
      description: 'Path relative to project root, e.g. data/sales.xlsx (no leading /input/).',
    },
    sheet: {
      description: 'Sheet name or 0-based index. Default: first sheet.',
    },
    header_row: {
      type: 'number',
      description: '1-based row number of column headers. Default 1.',
    },
    category_column: {
      description: 'Header name, Excel column letter (A), or 0-based index. Default: first column.',
    },
    series_columns: {
      type: 'array',
      description: 'Series columns by header name, letter, or index. Default: all numeric columns except category.',
      items: {},
    },
    data_range: {
      type: 'string',
      description: 'Optional Excel range, e.g. A1:F50.',
    },
    max_rows: {
      type: 'number',
      description: 'Max data rows after header. Default 500.',
    },
  },
  required: ['file_path'],
};

export default {
  type: 'function',
  name: 'insert_chart',
  icon: BarChart3,
  displayName: 'Insert chart',
  formatDisplayName: (args: {
    chart_kind?: string;
    anchor?: string;
    position?: string;
    data_source?: { file_path?: string };
  }) => {
    const src = args.data_source?.file_path ? ` from ${args.data_source.file_path}` : '';
    return `Insert ${args.chart_kind || 'chart'} ${args.position || 'after'} ${args.anchor || ''}${src}`;
  },
  description:
    'Insert a native editable Word chart before or after a paragraph (anchor per ANCHOR PROTOCOL). Chart kinds: column, line, pie, scatter. ' +
    'Data: either inline categories + series, or data_source pointing at a project Excel file (column/line/pie). ' +
    'Scatter: inline only (one series with x_values and values). After insert, call read_document or get_document_map before the next anchored operation.',
  parameters: {
    type: 'object',
    properties: {
      anchor: {
        type: 'string',
        description: DOC_TOOL_ANCHOR_DESC,
      },
      position: {
        type: 'string',
        enum: ['before', 'after'],
        description: 'Insert before or after the anchor paragraph. Default after.',
      },
      chart_kind: {
        type: 'string',
        enum: CHART_KINDS.length ? CHART_KINDS : ['column', 'line', 'pie', 'scatter'],
        description: 'Chart type template to use.',
      },
      title: {
        type: 'string',
        description: 'Optional chart title.',
      },
      data_source: dataSourceSchema,
      categories: {
        type: 'array',
        items: { type: 'string' },
        description: 'Category labels (column/line/pie). Not used when data_source is set.',
      },
      series: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            values: { type: 'array', items: { type: 'number' } },
            x_values: {
              type: 'array',
              items: { type: 'number' },
              description: 'Scatter only: X coordinates, same length as values.',
            },
          },
          required: ['name', 'values'],
        },
        description:
          'Inline data series. Not used when data_source is set. Pie: one series. Column/line: up to 12 series.',
      },
    },
    required: ['anchor', 'chart_kind'],
  },
  func,
} as unknown as ITool;
