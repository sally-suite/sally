/**
 * Zotero Web API client.
 * Ported from the Python zotero-mcp project using pyzotero.
 *
 * Zotero Web API v3 docs: https://www.zotero.org/support/dev/web_api/v3/start
 */
import axios, { AxiosInstance } from 'axios';
import * as fs from 'fs';
import * as path from 'path';
// @ts-ignore - pdf-parse doesn't have type definitions
const pdfParse = require('pdf-parse');

const ZOTERO_API_BASE = 'https://api.zotero.org';

export interface ZoteroAttachmentDetails {
  key: string;
  contentType: string;
}

/**
 * Create an axios instance configured for the Zotero Web API.
 * Accepts optional env overrides (e.g. from config.json) that take precedence over process.env.
 */
export function createZoteroClient(envOverrides?: Record<string, string>): AxiosInstance {
  const env = { ...process.env, ...(envOverrides || {}) } as Record<string, string>;
  const libraryId = env.ZOTERO_LIBRARY_ID || '';
  const libraryType = env.ZOTERO_LIBRARY_TYPE || 'user';
  const apiKey = env.ZOTERO_API_KEY || '';
  const local = env.ZOTERO_LOCAL || '';

  // If local mode is enabled, use local API.
  // The user can specify the exact base URL via ZOTERO_LOCAL_API_URL (e.g. "http://127.0.0.1:23119/api"),
  // otherwise defaults to the standard Zotero local API URL pattern.
  let baseURL: string;
  if (local === 'true' || local === 'yes' || local === '1') {
    if (env.ZOTERO_LOCAL_API_URL) {
      // Use user-specified local API URL (e.g. "http://127.0.0.1:23119/api")
      baseURL = env.ZOTERO_LOCAL_API_URL.replace(/\/+$/, '');
    } else {
      const localPort = env.ZOTERO_LOCAL_PORT || '23119';
      // Zotero local API: http://127.0.0.1:23119/api
      // The local API uses the same endpoint paths as the web API (requires /api prefix and /users/{id} prefix).
      baseURL = `http://127.0.0.1:${localPort}/api`;
    }
    // Local API still requires the user/group prefix (e.g. /users/0).
    // Use ZOTERO_LIBRARY_ID if set, otherwise fall back to 0 (the local API's magic value for "current user").
    baseURL = `${baseURL}/${libraryType}s/${libraryId || '0'}`;
  } else {
    baseURL = `${ZOTERO_API_BASE}/${libraryType}s/${libraryId}`;
  }

  const headers: Record<string, string> = {
    'Zotero-API-Version': '3',
  };

  // Local API doesn't require an API key
  if (apiKey && !(local === 'true' || local === 'yes' || local === '1')) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }

  return axios.create({
    baseURL,
    headers,
    timeout: 30000,
  });
}

/**
 * Get a single Zotero item by its key.
 */
export async function getItem(client: AxiosInstance, itemKey: string): Promise<any> {
  const response = await client.get(`/items/${itemKey}`);
  return response.data;
}

/**
 * Get children (attachments/notes) of a Zotero item.
 */
export async function getChildren(
  client: AxiosInstance,
  itemKey: string
): Promise<any[]> {
  const response = await client.get(`/items/${itemKey}/children`);
  return response.data;
}

/**
 * Search items in Zotero library.
 */
export async function searchItems(
  client: AxiosInstance,
  params: {
    q: string;
    qmode?: string;
    tag?: string;
    limit?: number;
  }
): Promise<any[]> {
  const queryParams: Record<string, any> = {
    q: params.q,
    qmode: params.qmode || 'titleCreatorYear',
    limit: params.limit || 10,
  };
  if (params.tag) {
    queryParams.tag = params.tag;
  }
  const response = await client.get('/items', { params: queryParams });
  return response.data;
}

/**
 * Get the file:// URL for an attachment from the Zotero local API.
 * The local API returns a 302 redirect to file:// URL, so we intercept it.
 */
async function getAttachmentFileUrl(
  client: AxiosInstance,
  itemKey: string
): Promise<string | null> {
  try {
    const response = await client.get(`/items/${itemKey}/file`, {
      maxRedirects: 0,
      validateStatus: (status) => status === 302,
    });
    const location = response.headers?.['location'] as string | undefined;
    if (location && location.startsWith('file://')) {
      return location;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Extract text from a local PDF file using pdf-parse.
 */
async function extractPdfText(filePath: string): Promise<string | null> {
  try {
    // Decode the file:// URL to a local path
    // file:///Users/... -> /Users/...
    const decodedPath = decodeURIComponent(filePath.replace(/^file:\/\//, ''));
    if (!fs.existsSync(decodedPath)) {
      return null;
    }
    const dataBuffer = fs.readFileSync(decodedPath);
    const data = await pdfParse(dataBuffer);
    return data.text || null;
  } catch {
    return null;
  }
}

/**
 * Get an attachment's full text content from Zotero.
 *
 * Strategy:
 * 1. Try Zotero's built-in text extraction (GET /items/{key}/file?content=json)
 * 2. If PDF attachment, follow 302 redirect to file:// URL and parse PDF locally
 * 3. Return null if both fail
 */
export async function getFullText(
  client: AxiosInstance,
  itemKey: string,
  contentType?: string
): Promise<{ content: string } | null> {
  // Strategy 1: Try Zotero's built-in text extraction (supports PDF/HTML notes)
  try {
    const response = await client.get(`/items/${itemKey}/file`, {
      params: { content: 'json' },
    });
    if (response.data?.content) {
      return response.data;
    }
  } catch {
    // Fall through to next strategy
  }

  // Strategy 2: For PDF attachments, follow redirect to local file and extract with pdf-parse
  if (contentType === 'application/pdf') {
    const fileUrl = await getAttachmentFileUrl(client, itemKey);
    if (fileUrl) {
      const text = await extractPdfText(fileUrl);
      if (text) {
        return { content: text };
      }
    }
  }

  return null;
}

/**
 * Find the best attachment for full-text extraction from a parent item's children.
 * Priority: PDF > HTML > others (sorted by size).
 */
export async function getAttachmentDetails(
  client: AxiosInstance,
  item: any
): Promise<ZoteroAttachmentDetails | null> {
  const data = item?.data || item;
  const itemType = data?.itemType;

  // Direct attachment - check if it's a PDF or other supported type
  if (itemType === 'attachment') {
    return {
      key: data.key,
      contentType: data.contentType || 'application/octet-stream',
    };
  }

  // For regular items, look for child attachments
  try {
    const children = await getChildren(client, data.key);

    const pdfs: Array<{ key: string; contentType: string; md5: string }> = [];
    const htmls: Array<{ key: string; contentType: string; md5: string }> = [];
    const others: Array<{ key: string; contentType: string; md5: string }> = [];

    for (const child of children) {
      const childData = child?.data || child;
      if (childData.itemType === 'attachment') {
        const contentType = childData.contentType || '';
        const md5 = childData.md5 || '';

        if (contentType === 'application/pdf') {
          pdfs.push({ key: childData.key, contentType, md5 });
        } else if (contentType === 'text/html') {
          htmls.push({ key: childData.key, contentType, md5 });
        } else {
          others.push({ key: childData.key, contentType, md5 });
        }
      }
    }

    // Return first match in priority order (sorted by md5 as proxy for size)
    const pickBest = (
      items: Array<{ key: string; contentType: string; md5: string }>
    ): ZoteroAttachmentDetails | null => {
      if (items.length === 0) return null;
      items.sort((a, b) => b.md5.localeCompare(a.md5));
      return { key: items[0].key, contentType: items[0].contentType };
    };

    return pickBest(pdfs) || pickBest(htmls) || pickBest(others);
  } catch {
    return null;
  }
}