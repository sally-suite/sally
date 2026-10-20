import { ChatState, ITool } from 'chat-list/types/plugin';
import docApi from '@api/doc';
import { BarChart3 } from 'lucide-react';
import { listWordChartKindIds, registerBuiltinWordChartKinds } from 'chat-list/utils/word-chart';

registerBuiltinWordChartKinds();
const CHART_KINDS = listWordChartKindIds();

export const func = async ({
  anchor,
  position = 'after',
  chart_kind,
  title,
  categories,
  series,
}: {
  anchor: string;
  position?: 'before' | 'after';
  chart_kind: string;
  title?: string;
  categories?: (string | number)[];
  series: { name: string; values: number[]; x_values?: number[] }[];
  context: ChatState;
}) => {
  if (!docApi.executeCommands) {
    return { success: false, message: 'executeCommands API is not available on this platform' };
  }

  const result = await docApi.executeCommands([
    {
      action: 'insert_chart',
      anchor,
      position,
      chart_kind,
      title,
      categories,
      series,
    },
  ]);

  if (result.success) {
    result.message =
      (result.message || '') +
      '\n\nIMPORTANT: The document anchors have changed. Call read_document or get_document_map before the next edit.';
  }
  return result;
};

export default {
  type: 'function',
  name: 'insert_chart',
  icon: BarChart3,
  displayName: 'Insert chart',
  formatDisplayName: (args: { chart_kind?: string; anchor?: string; position?: string }) =>
    `Insert ${args.chart_kind || 'chart'} ${args.position || 'after'} ${args.anchor || ''}`,
  description:
    'Insert a native editable Word chart before or after a paragraph anchor (§N). Chart kinds: column (clustered bar), line, pie, scatter. Use categories + series for column/line/pie; for scatter use one series with x_values and values. Regenerate anchors after insert.',
  parameters: {
    type: 'object',
    properties: {
      anchor: {
        type: 'string',
        description: 'Paragraph anchor from read_document / get_document_map, e.g. §3 or §0 for document start.',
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
      categories: {
        type: 'array',
        items: { type: 'string' },
        description: 'Category labels (required for column, line, pie).',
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
        description: 'Data series. Pie: exactly one series. Column/line: up to 12 series.',
      },
    },
    required: ['anchor', 'chart_kind', 'series'],
  },
  func,
} as unknown as ITool;
