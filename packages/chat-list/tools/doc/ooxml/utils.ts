import * as ooxmlApi from 'chat-list/utils/ooxml-tools';
import docApi from "@api/doc";

/**
 * Fetch OOXML from the platform API and parse it.
 * Throws if getOoxml is unavailable or returns empty.
 */
export async function fetchAndParseOoxml(): Promise<ReturnType<typeof ooxmlApi.parseOoxml>> {
  if (!docApi.getOoxml) {
    throw new Error('OOXML retrieval is not supported on this platform.');
  }
  const ooxml = await docApi.getOoxml();
  if (!ooxml) {
    throw new Error('Failed to retrieve OOXML from the document.');
  }
  return ooxmlApi.parseOoxml(ooxml);
}

/**
 * Serialize and write back modified OOXML via the platform API.
 * No-op if updateOoxml is not available.
 */
export async function writebackOoxml(handle: ReturnType<typeof ooxmlApi.parseOoxml>): Promise<void> {
  if (docApi.updateOoxml) {
    const modifiedXml = ooxmlApi.serializeOoxml(handle);
    await docApi.updateOoxml(modifiedXml);
  }
}
