/**
 * Word native chart (OOXML) — shared types for template bundles and chart data input.
 */

/** Max data series for column / line charts (cloned from template c:ser at runtime). */
export const MAX_WORD_CHART_CATEGORY_VALUE_SERIES = 12;

export interface WordChartExtent {
  cx: number;
  cy: number;
}

export interface WordChartTemplateManifest {
  kind: string;
  label: string;
  sourceChartIndex?: number;
  chartPartPath: string;
  stylePartPath: string;
  colorsPartPath: string;
  embeddingPartPath: string;
  extent: WordChartExtent;
}

/** Serialized template extracted from a reference .docx (see extract-word-chart-templates.mjs). */
export interface WordChartTemplateBundle {
  manifest: WordChartTemplateManifest;
  chartXml: string;
  styleXml: string;
  colorsXml: string;
  chartRelsXml: string;
  embeddingBase64: string;
  documentParagraphXml: string;
}

export interface WordChartSeriesInput {
  name: string;
  values: number[];
  /** Scatter charts: X coordinates (same length as values). */
  x_values?: number[];
}

export interface WordChartDataInput {
  title?: string;
  /** Category labels (bar / line / pie). Scatter may omit when using per-series x_values. */
  categories?: (string | number)[];
  series: WordChartSeriesInput[];
}

export interface WordChartBuildOptions {
  kind: string;
  data: WordChartDataInput;
  extent?: Partial<WordChartExtent>;
}

export interface WordChartKindDefinition {
  /** Registry id, e.g. "column" */
  id: string;
  label: string;
  validate(data: WordChartDataInput): string | null;
  patchChartXml(templateChartXml: string, data: WordChartDataInput): string;
}
