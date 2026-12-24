import type { WordChartDataInput, WordChartKindDefinition, WordChartTemplateBundle } from './types';
import { CHART_TEMPLATE_BUNDLES } from './generated/bundles';

const kindDefinitions = new Map<string, WordChartKindDefinition>();

export function registerWordChartKind(def: WordChartKindDefinition): void {
  if (kindDefinitions.has(def.id)) {
    console.warn(`[word-chart] Overwriting kind definition: ${def.id}`);
  }
  kindDefinitions.set(def.id, def);
}

export function getWordChartKind(id: string): WordChartKindDefinition | undefined {
  return kindDefinitions.get(id);
}

export function listWordChartKinds(): WordChartKindDefinition[] {
  return Array.from(kindDefinitions.values());
}

export function listWordChartKindIds(): string[] {
  return Array.from(kindDefinitions.keys());
}

export function getWordChartTemplateBundle(kind: string): WordChartTemplateBundle | undefined {
  return CHART_TEMPLATE_BUNDLES[kind];
}

export function validateWordChartInput(kind: string, data: WordChartDataInput): string | null {
  const def = kindDefinitions.get(kind);
  if (!def) return `Unknown chart kind "${kind}". Available: ${listWordChartKindIds().join(', ')}`;
  const bundle = CHART_TEMPLATE_BUNDLES[kind];
  if (!bundle) return `Chart template bundle missing for kind "${kind}".`;
  return def.validate(data);
}
