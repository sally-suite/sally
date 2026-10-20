import type { WordChartDataInput, WordChartKindDefinition } from '../types';
import { parseChartXml, patchChartTitle, patchScatterSeries, serializeChartXml } from '../patch-xml';
import { registerWordChartKind } from '../registry';

const scatter: WordChartKindDefinition = {
  id: 'scatter',
  label: 'Scatter chart (line + markers)',
  validate(data: WordChartDataInput): string | null {
    if (!data.series?.length) return 'series is required.';
    if (data.series.length > 1) return 'Scatter template currently supports one series.';
    const s = data.series[0];
    if (!s.name?.trim()) return 'series[0].name is required.';
    const xs = s.x_values;
    if (!xs?.length) return 'series[0].x_values is required for scatter charts.';
    if (xs.length !== s.values.length) {
      return 'series[0].x_values length must match values length.';
    }
    return null;
  },
  patchChartXml(templateChartXml: string, data: WordChartDataInput): string {
    const doc = parseChartXml(templateChartXml);
    patchChartTitle(doc, data.title);
    const s = data.series[0];
    patchScatterSeries(doc, [
      { name: s.name, values: s.values, x_values: s.x_values! },
    ]);
    return serializeChartXml(doc);
  },
};

export function registerScatterKind(): void {
  registerWordChartKind(scatter);
}
