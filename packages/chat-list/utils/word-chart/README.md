# Word native chart (OOXML) utilities

Insert **editable** Word charts via Flat OPC packages (`Range.insertOoxml`), using templates extracted from `docs/ChartSample.docx`.

## Layout

| Path | Role |
|------|------|
| `types.ts` | Input / template / kind definition types |
| `registry.ts` | Kind registry + template bundle lookup |
| `kinds/` | Per–chart-type validation + `patchChartXml` |
| `patch-xml.ts` | Shared DrawingML cache patching (`ensureChartSeriesCount` clones `c:ser` beyond template) |
| `build-flat-opc.ts` | Assemble `pkg:package` for Office.js |
| `generated/bundles.ts` | **Generated** template payloads (run extract script) |
| `data/word-chart-templates/` | Human-readable template parts (source of truth on disk) |

## Regenerate templates

```bash
node docs/scripts/extract-word-chart-templates.mjs
```

## Add a new chart kind (extension)

1. Create a chart in Word, save as `.docx`, or add a new chart to `ChartSample.docx`.
2. Extend `CHART_MAP` in `docs/scripts/extract-word-chart-templates.mjs` and re-run the script.
3. Add `kinds/your-kind.ts`:
   - `validate(data)` — business rules
   - `patchChartXml(template, data)` — usually compose helpers from `patch-xml.ts`
   - `registerWordChartKind({ id, label, ... })`
4. Import your registrar from `kinds/index.ts`.

Optional: add a **new** `WordChartKindDefinition` at runtime via `registerWordChartKind` and register a custom bundle by extending `CHART_TEMPLATE_BUNDLES` (advanced).

## Tooling

Agent tool: `insert_chart` (see `tools/doc/writer/insert-chart.tsx`).  
Host command: `executeCommands` action `insert_chart`.
