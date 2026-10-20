import {
  MAX_WORD_CHART_CATEGORY_VALUE_SERIES,
  type WordChartDataInput,
  type WordChartKindDefinition,
} from '../types';
import { parseChartXml, patchCategoryValueSeries, patchChartTitle, serializeChartXml } from '../patch-xml';
import { registerWordChartKind } from '../registry';

function validateCategorySeries(data: WordChartDataInput, maxSeries: number): string | null {
  if (!data.categories?.length) return 'categories is required and must be non-empty.';
  if (!data.series?.length) return 'series is required and must be non-empty.';
  if (data.series.length > maxSeries) {
    return `At most ${maxSeries} series supported for this chart kind.`;
  }
  const n = data.categories.length;
  for (let i = 0; i < data.series.length; i++) {
    const s = data.series[i];
    if (!s.name?.trim()) return `series[${i}].name is required.`;
    if (s.values.length !== n) {
      return `series[${i}].values length (${s.values.length}) must match categories (${n}).`;
    }
  }
  return null;
}

function patchCategoryChart(templateChartXml: string, data: WordChartDataInput): string {
  const doc = parseChartXml(templateChartXml);
  patchChartTitle(doc, data.title);
  patchCategoryValueSeries(
    doc,
    data.categories!.map(String),
    data.series.map((s) => ({ name: s.name, values: s.values })),
  );
  return serializeChartXml(doc);
}

export function registerCategoryValueKinds(): void {
  const column: WordChartKindDefinition = {
    id: 'column',
    label: 'Clustered column (bar)',
    validate: (data) => validateCategorySeries(data, MAX_WORD_CHART_CATEGORY_VALUE_SERIES),
    patchChartXml: patchCategoryChart,
  };
  const line: WordChartKindDefinition = {
    id: 'line',
    label: 'Line chart',
    validate: (data) => validateCategorySeries(data, MAX_WORD_CHART_CATEGORY_VALUE_SERIES),
    patchChartXml: patchCategoryChart,
  };
  const pie: WordChartKindDefinition = {
    id: 'pie',
    label: 'Pie chart',
    validate: (data) => {
      const err = validateCategorySeries(data, 1);
      if (err) return err;
      if (data.series.length !== 1) return 'Pie chart supports exactly one series.';
      return null;
    },
    patchChartXml: patchCategoryChart,
  };
  registerWordChartKind(column);
  registerWordChartKind(line);
  registerWordChartKind(pie);
}
