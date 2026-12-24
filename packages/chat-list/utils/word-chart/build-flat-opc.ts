import type { WordChartBuildOptions } from './types';
import {
  getWordChartKind,
  getWordChartTemplateBundle,
  validateWordChartInput,
} from './registry';
import {
  patchDocumentParagraphChartRel,
  patchDocumentParagraphExtent,
} from './patch-xml';
import { registerBuiltinWordChartKinds } from './kinds';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const PKG_NS = 'http://schemas.microsoft.com/office/2006/xmlPackage';
const REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const CHART_REL =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart';

/** Word relationship ids must match rId[0-9]+ (see ECMA-376 / Office JS). */
const CHART_DOCUMENT_REL_ID = 'rId1';

/** Strip XML declaration and BOM — invalid inside Flat OPC pkg:xmlData. */
export function stripXmlProlog(xml: string): string {
  return xml.replace(/^\uFEFF?<\?xml[^?]*\?>\s*/i, '').trim();
}

function chartRelsPartName(chartPartPath: string): string {
  const file = chartPartPath.split('/').pop() || 'chart1.xml';
  return `/word/charts/_rels/${file}.rels`;
}

function xmlPart(partName: string, contentType: string, xml: string): string {
  const inner = stripXmlProlog(xml);
  return `
  <pkg:part pkg:name="${partName}" pkg:contentType="${contentType}">
    <pkg:xmlData>${inner}</pkg:xmlData>
  </pkg:part>`;
}

function binaryPart(partName: string, contentType: string, base64: string): string {
  return `
  <pkg:part pkg:name="${partName}" pkg:contentType="${contentType}" pkg:compression="store">
    <pkg:binaryData>${base64}</pkg:binaryData>
  </pkg:part>`;
}

/**
 * Build a Flat OPC package string suitable for Word `Range.insertOoxml`.
 */
export function buildWordChartFlatOpc(options: WordChartBuildOptions): string {
  registerBuiltinWordChartKinds();

  const { kind, data, extent: extentOverride } = options;
  const validationError = validateWordChartInput(kind, data);
  if (validationError) {
    throw new Error(validationError);
  }

  const def = getWordChartKind(kind)!;
  const bundle = getWordChartTemplateBundle(kind)!;
  const manifest = bundle.manifest;

  const patchedChartXml = def.patchChartXml(bundle.chartXml, data);

  const cx = extentOverride?.cx ?? manifest.extent.cx;
  const cy = extentOverride?.cy ?? manifest.extent.cy;
  let paragraphXml = patchDocumentParagraphChartRel(
    bundle.documentParagraphXml,
    CHART_DOCUMENT_REL_ID,
  );
  paragraphXml = patchDocumentParagraphExtent(paragraphXml, cx, cy);
  paragraphXml = sanitizeChartParagraphXml(paragraphXml);

  const chartPartName = `/word/${manifest.chartPartPath}`;
  const stylePartName = `/word/${manifest.stylePartPath}`;
  const colorsPartName = `/word/${manifest.colorsPartPath}`;
  const embeddingPartName = `/word/${manifest.embeddingPartPath}`;

  const documentRels = `
    <Relationships xmlns="${REL_NS}">
      <Relationship Id="${CHART_DOCUMENT_REL_ID}" Type="${CHART_REL}" Target="${manifest.chartPartPath}"/>
    </Relationships>`;

  const body = `
    <w:document xmlns:w="${W_NS}"
      xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
      xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"
      xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
      xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart"
      xmlns:wp14="http://schemas.microsoft.com/office/word/2010/wordprocessingDrawing"
      xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"
      xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"
      mc:Ignorable="w14 wp14">
      <w:body>
        ${paragraphXml}
      </w:body>
    </w:document>`;

  return `<pkg:package xmlns:pkg="${PKG_NS}">
  <pkg:part pkg:name="/_rels/.rels" pkg:contentType="application/vnd.openxmlformats-package.relationships+xml">
    <pkg:xmlData>
      <Relationships xmlns="${REL_NS}">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
      </Relationships>
    </pkg:xmlData>
  </pkg:part>
  <pkg:part pkg:name="/word/_rels/document.xml.rels" pkg:contentType="application/vnd.openxmlformats-package.relationships+xml">
    <pkg:xmlData>${documentRels}</pkg:xmlData>
  </pkg:part>
  ${xmlPart('/word/document.xml', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml', body)}
  ${xmlPart(chartPartName, 'application/vnd.openxmlformats-officedocument.drawingml.chart+xml', patchedChartXml)}
  ${xmlPart(stylePartName, 'application/vnd.ms-office.chartstyle+xml', bundle.styleXml)}
  ${xmlPart(colorsPartName, 'application/vnd.ms-office.chartcolorstyle+xml', bundle.colorsXml)}
  ${xmlPart(chartRelsPartName(manifest.chartPartPath), 'application/vnd.openxmlformats-package.relationships+xml', bundle.chartRelsXml)}
  ${binaryPart(embeddingPartName, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', bundle.embeddingBase64)}
</pkg:package>`;
}

/**
 * Remove ids that must be unique per document / drawing (copied from template).
 */
function sanitizeChartParagraphXml(paragraphXml: string): string {
  let xml = stripXmlProlog(paragraphXml);
  xml = xml.replace(/\s*w14:paraId="[^"]*"/g, '');
  xml = xml.replace(/\s*w14:textId="[^"]*"/g, '');
  xml = xml.replace(/\s*w:rsid[A-Za-z]*="[^"]*"/g, '');
  xml = xml.replace(/\s*wp14:anchorId="[^"]*"/g, '');
  xml = xml.replace(/\s*wp14:editId="[^"]*"/g, '');
  const docPrId = Math.floor(Math.random() * 1_000_000_000);
  xml = xml.replace(/<wp:docPr id="\d+"/, `<wp:docPr id="${docPrId}"`);
  return xml;
}
