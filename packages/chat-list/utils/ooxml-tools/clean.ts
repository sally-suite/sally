/**
 * OOXML string cleaning — strip noise attributes from serialized OOXML.
 *
 * These attributes are internal bookkeeping IDs (revision save IDs, paragraph
 * GUIDs, etc.) that Word uses for session management and merge resolution.
 * They bloat the OOXML output without helping the model understand or edit
 * the document structure.
 */

/** Qualified names of attributes to remove, e.g. "w:rsidR", "w14:paraId". */
const NOISE_ATTRS = [
  // revision save IDs (w namespace)
  'w:rsidR',
  'w:rsidRPr',
  'w:rsidRDefault',
  'w:rsidP',
  'w:rsidTr',
  // paragraph / text GUIDs (w14 namespace)
  'w14:paraId',
  'w14:textId',
];

/** Noise namespace declarations */
const NOISE_NS = [
  'w14',  // Word 2010
  'w15',  // Word 2012
  'mc',   // Markup Compatibility
  'wpc',  // Word for Mac
  'wpg',  // Word page guide
  'wpi',  // Word page info
  'wps',  // Word shape
  'r',    // Relationships
  'wp',   // Drawing
  'a',    // DrawingML main
  'pic',  // DrawingML picture
  'w'
];

/** Pattern: <space><attrName>="<any non-quote chars>" */
const NOISE_RE = new RegExp(
  `\\s+(?:${NOISE_ATTRS.join('|')})="[^"]*"`,
  'g'
);

/** Pattern: <space>xmlns:<prefix>="<any non-quote chars>" */
const NOISE_NS_RE = new RegExp(
  `\\s+xmlns:(?:${NOISE_NS.join('|')})="[^"]*"`,
  'g'
);

/**
 * Strip noise attributes from a serialized OOXML string.
 * Does NOT modify the DOM — operates purely on the string.
 */
export function stripNoiseAttrs(xml: string): string {
  return xml.replace(NOISE_RE, '').replace(NOISE_NS_RE, '');
}
