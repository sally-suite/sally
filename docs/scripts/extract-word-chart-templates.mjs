/**
 * Extract per-chart template bundles from docs/ChartSample.docx.
 *
 * Output:
 *   packages/chat-list/data/word-chart-templates/<kind>/manifest.json + parts
 *   packages/chat-list/utils/word-chart/generated/bundles.ts (importable by runtime)
 *
 * Usage: node docs/scripts/extract-word-chart-templates.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const SAMPLE = path.join(ROOT, 'docs/ChartSample.docx');
const OUT_DIR = path.join(ROOT, 'packages/chat-list/data/word-chart-templates');
const GENERATED = path.join(ROOT, 'packages/chat-list/utils/word-chart/generated/bundles.ts');

/** chart index in ChartSample.docx → registry kind id */
const CHART_MAP = [
  { index: 1, kind: 'column', label: 'Clustered column (bar)' },
  { index: 2, kind: 'line', label: 'Line chart' },
  { index: 3, kind: 'pie', label: 'Pie chart' },
  { index: 4, kind: 'scatter', label: 'Scatter chart (line + markers)' },
];

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
}

function readExtracted(root, name) {
  const full = path.join(root, name);
  if (!fs.existsSync(full)) throw new Error(`Missing extracted file: ${name}`);
  return fs.readFileSync(full);
}

function extractParagraph(docXml, paragraphIndex) {
  const doc = new DOMParser().parseFromString(docXml, 'text/xml');
  const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
  if (!body) throw new Error('No w:body in document.xml');
  const paragraphs = [];
  for (let i = 0; i < body.childNodes.length; i++) {
    const n = body.childNodes[i];
    if (n.nodeType === 1 && n.localName === 'p') paragraphs.push(n);
  }
  const p = paragraphs[paragraphIndex - 1];
  if (!p) throw new Error(`Paragraph ${paragraphIndex} not found (${paragraphs.length} total)`);
  const ser = new XMLSerializer();
  return ser.serializeToString(p);
}

function escapeForTs(str) {
  return str.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
}

function main() {
  if (!fs.existsSync(SAMPLE)) {
    console.error('Missing', SAMPLE);
    process.exit(1);
  }

  const extractRoot = fs.mkdtempSync(path.join(path.dirname(OUT_DIR), '.chart-sample-'));
  execSync(`unzip -o -q "${SAMPLE}" -d "${extractRoot}"`);

  const docXml = readExtracted(extractRoot, 'word/document.xml').toString('utf8');

  const bundles = {};

  for (const { index, kind, label } of CHART_MAP) {
    const chartBase = `chart${index}`;
    const chartXml = readExtracted(extractRoot, `word/charts/${chartBase}.xml`).toString('utf8');
    const styleXml = readExtracted(extractRoot, `word/charts/style${index}.xml`).toString('utf8');
    const colorsXml = readExtracted(extractRoot, `word/charts/colors${index}.xml`).toString('utf8');
    const chartRels = readExtracted(extractRoot, `word/charts/_rels/${chartBase}.xml.rels`).toString('utf8');
    const embeddingName = extractEmbeddingName(chartRels);
    const embeddingPath = `word/embeddings/${embeddingName}`;
    const embeddingBuf = readExtracted(extractRoot, embeddingPath);
    const paragraphXml = extractParagraph(docXml, index);

    const extent = parseExtent(paragraphXml);

    const kindDir = path.join(OUT_DIR, kind);
    ensureDir(kindDir);
    fs.writeFileSync(path.join(kindDir, 'chart.xml'), chartXml);
    fs.writeFileSync(path.join(kindDir, 'style.xml'), styleXml);
    fs.writeFileSync(path.join(kindDir, 'colors.xml'), colorsXml);
    fs.writeFileSync(path.join(kindDir, 'chart.xml.rels'), chartRels);
    fs.writeFileSync(path.join(kindDir, 'embedding.xlsx'), embeddingBuf);
    fs.writeFileSync(path.join(kindDir, 'document-paragraph.xml'), paragraphXml);

    const manifest = {
      kind,
      label,
      sourceChartIndex: index,
      chartPartPath: `charts/${chartBase}.xml`,
      stylePartPath: `charts/style${index}.xml`,
      colorsPartPath: `charts/colors${index}.xml`,
      embeddingPartPath: `embeddings/${embeddingName}`,
      extent,
    };
    fs.writeFileSync(path.join(kindDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

    bundles[kind] = {
      manifest,
      chartXml,
      styleXml,
      colorsXml,
      chartRels,
      embeddingBase64: embeddingBuf.toString('base64'),
      documentParagraphXml: paragraphXml,
    };
    console.log(`Extracted ${kind} → ${kindDir}`);
  }

  writeGeneratedTs(bundles);
  fs.rmSync(extractRoot, { recursive: true, force: true });
  console.log('Wrote', GENERATED);
}

function extractEmbeddingName(chartRelsXml) {
  const m = chartRelsXml.match(/Target="\.\.\/embeddings\/([^"]+)"/);
  if (!m) throw new Error('Could not find embedding target in chart rels');
  return m[1];
}

function parseExtent(paragraphXml) {
  const cx = paragraphXml.match(/cx="(\d+)"/);
  const cy = paragraphXml.match(/cy="(\d+)"/);
  return {
    cx: cx ? Number(cx[1]) : 5274310,
    cy: cy ? Number(cy[1]) : 3076575,
  };
}

function writeGeneratedTs(bundles) {
  ensureDir(path.dirname(GENERATED));
  const lines = [
    '/* eslint-disable */',
    '/** Auto-generated by docs/scripts/extract-word-chart-templates.mjs — do not edit. */',
    "import type { WordChartTemplateBundle } from '../types';",
    '',
    'export const CHART_TEMPLATE_BUNDLES: Record<string, WordChartTemplateBundle> = {',
  ];

  for (const [kind, b] of Object.entries(bundles)) {
    lines.push(`  ${JSON.stringify(kind)}: {`);
    lines.push(`    manifest: ${JSON.stringify(b.manifest)},`);
    lines.push(`    chartXml: \`${escapeForTs(b.chartXml)}\`,`);
    lines.push(`    styleXml: \`${escapeForTs(b.styleXml)}\`,`);
    lines.push(`    colorsXml: \`${escapeForTs(b.colorsXml)}\`,`);
    lines.push(`    chartRelsXml: \`${escapeForTs(b.chartRels)}\`,`);
    lines.push(`    embeddingBase64: '${b.embeddingBase64}',`);
    lines.push(`    documentParagraphXml: \`${escapeForTs(b.documentParagraphXml)}\`,`);
    lines.push('  },');
  }
  lines.push('};');
  lines.push('');
  fs.writeFileSync(GENERATED, lines.join('\n'));
}

main();
