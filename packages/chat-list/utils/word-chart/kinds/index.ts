import { registerCategoryValueKinds } from './category-value';
import { registerScatterKind } from './scatter';

let initialized = false;

/** Register all built-in chart kinds. Safe to call multiple times. */
export function registerBuiltinWordChartKinds(): void {
  if (initialized) return;
  registerCategoryValueKinds();
  registerScatterKind();
  initialized = true;
}
