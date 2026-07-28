/**
 * Dynamically load the XSL stylesheet on first use.
 * The .xsl file (~185KB) is split into a separate webpack chunk,
 * so it only loads when MathML→OOXML conversion is actually needed.
 */
let cachedProcessor: XSLTProcessor | null = null;

async function getProcessor(): Promise<XSLTProcessor> {
  if (cachedProcessor) {
    return cachedProcessor;
  }

  // Dynamic import: webpack splits this ~185KB xsl into its own chunk
  const { default: xslContent } = await import('./mathml2omml.xsl');

  const parser = new DOMParser();
  const xslDoc = parser.parseFromString(xslContent, 'application/xml');

  const processor = new XSLTProcessor();
  processor.importStylesheet(xslDoc);

  cachedProcessor = processor;
  return processor;
}

/**
 * Convert MathML string to OOXML (Office Open XML Math) string
 * using XSLT transformation.
 *
 * @param mmlString - The MathML XML string to convert
 * @returns The resulting OOML (Office Math) XML string
 */
export async function mml2omml(mmlString: string): Promise<string> {
  const parser = new DOMParser();

  // Parse the MathML input
  const mmlDoc = parser.parseFromString(mmlString, 'application/xml');

  // Apply XSLT transformation
  const processor = await getProcessor();
  const resultDoc = processor.transformToDocument(mmlDoc);

  // Serialize the result to string
  const serializer = new XMLSerializer();
  return serializer.serializeToString(resultDoc);
}

export default mml2omml;
