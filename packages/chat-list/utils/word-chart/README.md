# Word native chart (OOXML) utilities

Insert **editable** Word charts via Flat OPC packages (`Range.insertOoxml`), using the pre-extracted template payloads committed in `generated/bundles.ts`.

## Layout

| Path | Role |
|------|------|
| `types.ts` | Input / template / kind definition types |
| `registry.ts` | Kind registry + template bundle lookup |
| `kinds/` | Per–chart-type validation + `patchChartXml` |
| `patch-xml.ts` | Shared DrawingML cache patching (`ensureChartSeriesCount` clones `c:ser` beyond template) |
| `build-flat-opc.ts` | Assemble `pkg:package` for Office.js |
| `generated/bundles.ts` | **Generated** template payloads (committed; ready to use) |
| `data/word-chart-templates/` | Human-readable template parts (local copy, not committed) |

## Regenerate templates

The extraction script and the sample document (`ChartSample.docx`) are internal assets and are **not included** in this repository. The committed `generated/bundles.ts` is ready to use; regeneration requires the internal extraction script.

## Add a new chart kind (extension)

1. Create a chart in Word and save it as a `.docx` sample.
2. Extract its chart parts and rebuild `generated/bundles.ts` (requires the internal extraction script, not shipped here).
3. Add `kinds/your-kind.ts`:
   - `validate(data)` — business rules
   - `patchChartXml(template, data)` — usually compose helpers from `patch-xml.ts`
   - `registerWordChartKind({ id, label, ... })`
4. Import your registrar from `kinds/index.ts`.

Optional: add a **new** `WordChartKindDefinition` at runtime via `registerWordChartKind` and register a custom bundle by extending `CHART_TEMPLATE_BUNDLES` (advanced).

## Tooling

Agent tool: `insert_chart` (see `tools/doc/writer/insert-chart.tsx`).  
Host command: `executeCommands` action `insert_chart`.
