/**
 * Zotero Web API client.
 * Ported from the Python zotero-mcp project using pyzotero.
 *
 * Zotero Web API v3 docs: https://www.zotero.org/support/dev/web_api/v3/start
 */
import axios, { AxiosInstance } from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import type { BuiltinMCPContext } from '../types';
// @ts-ignore - pdf-parse doesn't have type definitions
const pdfParse = require('pdf-parse');

const ZOTERO_API_BASE = 'https://api.zotero.org';

export interface ZoteroAttachmentDetails {
  key: string;
  contentType: string;
}

export interface ResolvedZoteroConfig {
  env: Record<string, string>;
  /** Project-linked collection key (from zotero_project_links), if any. */
  collectionKey?: string | null;
}

/**
 * Resolve the Zotero connection for the current call.
 *
 * Priority: per-user DB config (saved by the Zotero tab frontend) > static
 * config.json env (baseEnv). Falls back to baseEnv when no user context or
 * the DB lookup fails, so legacy config.json setups keep working.
 */
export async function resolveZoteroConfig(
  ctx?: BuiltinMCPContext,
  baseEnv?: Record<string, string>
): Promise<ResolvedZoteroConfig> {
  const env: Record<string, string> = { ...(baseEnv || {}) };
  const result: ResolvedZoteroConfig = { env, collectionKey: null };

  if (!ctx?.email) {
    console.log(`[zotero:client] resolveZoteroConfig: no user context, using config.json env`);
    return result;
  }

  try {
    // models/zotero exists only in deployments that ship the Zotero tab frontend.
    // Load it lazily so builds without the model still work (config.json fallback).
    let ZoteroAccountConfig: any;
    let ZoteroProjectLink: any;
    try {
      const models = require('../../models/zotero');
      ZoteroAccountConfig = models.ZoteroAccountConfig;
      ZoteroProjectLink = models.ZoteroProjectLink;
    } catch {
      console.log('[zotero:client] resolveZoteroConfig: DB models unavailable, using config.json env');
      return result;
    }
    const account = await ZoteroAccountConfig.findOne({ where: { email: ctx.email } });
    if (account && account.mode === 'local') {
      env.ZOTERO_LOCAL = 'true';
      env.ZOTERO_LOCAL_API_URL = account.url || 'http://localhost:23119/api';
      delete env.ZOTERO_LIBRARY_TYPE;
      env.ZOTERO_LIBRARY_ID = env.ZOTERO_LIBRARY_ID || '';
      console.log(`[zotero:client] resolveZoteroConfig: DB local mode, url="${env.ZOTERO_LOCAL_API_URL}"`);
    } else if (account && account.mode === 'remote' && account.user_id) {
      delete env.ZOTERO_LOCAL;
      delete env.ZOTERO_LOCAL_API_URL;
      env.ZOTERO_LIBRARY_ID = account.user_id;
      env.ZOTERO_LIBRARY_TYPE = 'user';
      env.ZOTERO_API_KEY = account.api_key || '';
      console.log(`[zotero:client] resolveZoteroConfig: DB remote mode, userId="${account.user_id}", apiKey present=${!!account.api_key}`);
    } else {
      console.log(`[zotero:client] resolveZoteroConfig: no DB config for "${ctx.email}", falling back to config.json env`);
      return result;
    }

    // Project-level link: narrow the library / collection scope.
    if (ctx.projectId !== undefined && ctx.projectId !== null) {
      const link = await ZoteroProjectLink.findOne({
        where: { email: ctx.email, project_id: Number(ctx.projectId) },
      });
      if (link) {
        if (link.library_scope && link.library_scope.startsWith('group:')) {
          env.ZOTERO_LIBRARY_TYPE = 'group';
          env.ZOTERO_LIBRARY_ID = link.library_scope.slice(6);
          console.log(`[zotero:client] resolveZoteroConfig: project link group library id="${env.ZOTERO_LIBRARY_ID}"`);
        }
        if (link.collection_key) {
          result.collectionKey = link.collection_key;
          console.log(`[zotero:client] resolveZoteroConfig: project link collection="${link.collection_key}"`);
        }
      }
    }
  } catch (err: any) {
    console.warn(`[zotero:client] resolveZoteroConfig: DB lookup failed, falling back to config.json env:`, err.message);
  }

  return result;
}

/**
 * Cache of axios clients keyed by baseURL + auth, so repeated tool calls reuse
 * the same instance instead of creating a new one per call.
 */
const clientCache = new Map<string, AxiosInstance>();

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

  console.log(`[zotero:client] createZoteroClient: ZOTERO_LOCAL="${local}", ZOTERO_LIBRARY_ID="${libraryId}", ZOTERO_LIBRARY_TYPE="${libraryType}"`);
  if (env.ZOTERO_LOCAL_API_URL) {
    console.log(`[zotero:client]   ZOTERO_LOCAL_API_URL="${env.ZOTERO_LOCAL_API_URL}"`);
  }
  if (env.ZOTERO_LOCAL_PORT) {
    console.log(`[zotero:client]   ZOTERO_LOCAL_PORT="${env.ZOTERO_LOCAL_PORT}"`);
  }
  console.log(`[zotero:client]   API key present: ${apiKey ? 'yes' : 'no'}`);
  console.log(`[zotero:client]   All ZOTERO_ env vars:`, Object.fromEntries(Object.entries(env).filter(([k]) => k.startsWith('ZOTERO_'))));

  // If local mode is enabled, use local API.
  // The user can specify the exact base URL via ZOTERO_LOCAL_API_URL (e.g. "http://127.0.0.1:23119/api"),
  // otherwise defaults to the standard Zotero local API URL pattern.
  let baseURL: string;
  if (local === 'true' || local === 'yes' || local === '1') {
    if (env.ZOTERO_LOCAL_API_URL) {
      // Use user-specified local API URL, ensuring it has the /api prefix
      baseURL = env.ZOTERO_LOCAL_API_URL.replace(/\/+$/, '');
      // If the custom URL does not end with /api, add it (e.g. "http://127.0.0.1:23119" → "http://127.0.0.1:23119/api")
      if (!baseURL.endsWith('/api')) {
        baseURL = `${baseURL}/api`;
        console.log(`[zotero:client]   ZOTERO_LOCAL_API_URL missing '/api' suffix, appended: "${baseURL}"`);
      }
    } else {
      const localPort = env.ZOTERO_LOCAL_PORT || '23119';
      // Zotero local API: http://127.0.0.1:23119/api
      // The local API uses the same endpoint paths as the web API (requires /api prefix and /users/{id} prefix).
      baseURL = `http://127.0.0.1:${localPort}/api`;
    }
    // Local API still requires the user/group prefix (e.g. /users/0).
    // Use ZOTERO_LIBRARY_ID if set, otherwise fall back to 0 (the local API's magic value for "current user").
    const localLibraryId = libraryId || '0';
    baseURL = `${baseURL}/${libraryType}s/${localLibraryId}`;
    console.log(`[zotero:client] LOCAL mode: baseURL="${baseURL}" (libraryId used: "${localLibraryId}")`);
  } else {
    baseURL = `${ZOTERO_API_BASE}/${libraryType}s/${libraryId}`;
    console.log(`[zotero:client] REMOTE mode: baseURL="${baseURL}"`);
  }

  const headers: Record<string, string> = {
    'Zotero-API-Version': '3',
  };

  // Local API doesn't require an API key
  if (apiKey && !(local === 'true' || local === 'yes' || local === '1')) {
    headers['Authorization'] = `Bearer ${apiKey}`;
  }

  // Reuse cached client for the same base URL + credentials
  const cacheKey = `${baseURL}|${headers['Authorization'] || ''}`;
  const cached = clientCache.get(cacheKey);
  if (cached) {
    console.log(`[zotero:client] createZoteroClient: reusing cached client for "${baseURL}"`);
    return cached;
  }

  const client = axios.create({
    baseURL,
    headers,
    timeout: 30000,
  });
  clientCache.set(cacheKey, client);
  return client;
}

/**
 * Get a single Zotero item by its key.
 */
export async function getItem(client: AxiosInstance, itemKey: string): Promise<any> {
  const url = `/items/${itemKey}`;
  console.log(`[zotero:client] getItem: GET ${client.defaults.baseURL}${url}`);
  try {
    const response = await client.get(url);
    console.log(`[zotero:client] getItem: status=${response.status}, headers=`, response.headers);
    return response.data;
  } catch (error: any) {
    if (error.response) {
      console.error(`[zotero:client] getItem: ERROR status=${error.response.status}, data=`, error.response.data);
    } else if (error.request) {
      console.error(`[zotero:client] getItem: ERROR no response received (network/timeout):`, error.message);
    } else {
      console.error(`[zotero:client] getItem: ERROR`, error.message);
    }
    throw error;
  }
}

/**
 * Get children (attachments/notes) of a Zotero item.
 */
export async function getChildren(
  client: AxiosInstance,
  itemKey: string
): Promise<any[]> {
  const url = `/items/${itemKey}/children`;
  console.log(`[zotero:client] getChildren: GET ${client.defaults.baseURL}${url}`);
  try {
    const response = await client.get(url);
    console.log(`[zotero:client] getChildren: status=${response.status}, children count=${Array.isArray(response.data) ? response.data.length : 'non-array'}`);
    return response.data;
  } catch (error: any) {
    if (error.response) {
      console.error(`[zotero:client] getChildren: ERROR status=${error.response.status}, data=`, error.response.data);
    } else if (error.request) {
      console.error(`[zotero:client] getChildren: ERROR no response received (network/timeout):`, error.message);
    } else {
      console.error(`[zotero:client] getChildren: ERROR`, error.message);
    }
    throw error;
  }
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
    /** Optional collection key to scope the search to a project-linked collection. */
    collection?: string;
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
  const url = params.collection ? `/collections/${params.collection}/items` : `/items`;
  console.log(`[zotero:client] searchItems: GET ${client.defaults.baseURL}${url} params=`, queryParams);
  try {
    const response = await client.get(url, { params: queryParams });
    console.log(`[zotero:client] searchItems: status=${response.status}, results count=${Array.isArray(response.data) ? response.data.length : 'non-array'}`);
    return response.data;
  } catch (error: any) {
    if (error.response) {
      console.error(`[zotero:client] searchItems: ERROR status=${error.response.status}, data=`, error.response.data);
    } else if (error.request) {
      console.error(`[zotero:client] searchItems: ERROR no response received (network/timeout):`, error.message);
    } else {
      console.error(`[zotero:client] searchItems: ERROR`, error.message);
    }
    throw error;
  }
}

/**
 * Get the file:// URL for an attachment from the Zotero local API.
 * The local API returns a 302 redirect to file:// URL, so we intercept it.
 */
async function getAttachmentFileUrl(
  client: AxiosInstance,
  itemKey: string
): Promise<string | null> {
  const url = `/items/${itemKey}/file`;
  console.log(`[zotero:client] getAttachmentFileUrl: GET ${client.defaults.baseURL}${url} (expecting 302 redirect)`);
  try {
    const response = await client.get(url, {
      maxRedirects: 0,
      validateStatus: (status) => status === 302,
    });
    const location = response.headers?.['location'] as string | undefined;
    console.log(`[zotero:client] getAttachmentFileUrl: status=${response.status}, location="${location}"`);
    if (location && location.startsWith('file://')) {
      return location;
    }
    console.log(`[zotero:client] getAttachmentFileUrl: location is not a file:// URL, returning null`);
    return null;
  } catch (error: any) {
    if (error.response) {
      console.warn(`[zotero:client] getAttachmentFileUrl: got status=${error.response.status} (not 302), data=`, error.response.data);
    } else if (error.request) {
      console.warn(`[zotero:client] getAttachmentFileUrl: no response received (network/timeout):`, error.message);
    } else {
      console.warn(`[zotero:client] getAttachmentFileUrl: exception:`, error.message);
    }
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
    console.log(`[zotero:client] extractPdfText: trying to extract from local path="${decodedPath}"`);
    if (!fs.existsSync(decodedPath)) {
      console.warn(`[zotero:client] extractPdfText: file does not exist at "${decodedPath}"`);
      return null;
    }
    const dataBuffer = fs.readFileSync(decodedPath);
    const data = await pdfParse(dataBuffer);
    console.log(`[zotero:client] extractPdfText: extracted ${data.text?.length || 0} characters`);
    return data.text || null;
  } catch (error: any) {
    console.warn(`[zotero:client] extractPdfText: exception:`, error.message);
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
  console.log(`[zotero:client] getFullText: itemKey="${itemKey}", contentType="${contentType}"`);

  // Strategy 1: Try Zotero's built-in text extraction (supports PDF/HTML notes)
  try {
    const url = `/items/${itemKey}/file`;
    console.log(`[zotero:client] getFullText: Strategy 1 - GET ${client.defaults.baseURL}${url}?content=json`);
    const response = await client.get(url, {
      params: { content: 'json' },
    });
    console.log(`[zotero:client] getFullText: Strategy 1 - status=${response.status}, has content=${!!response.data?.content}`);
    if (response.data?.content) {
      return response.data;
    }
  } catch (error: any) {
    if (error.response) {
      console.warn(`[zotero:client] getFullText: Strategy 1 failed - status=${error.response.status}, data=`, error.response.data);
    } else if (error.request) {
      console.warn(`[zotero:client] getFullText: Strategy 1 failed - no response:`, error.message);
    } else {
      console.warn(`[zotero:client] getFullText: Strategy 1 failed:`, error.message);
    }
    // Fall through to next strategy
  }

  // Strategy 2: For PDF attachments, follow redirect to local file and extract with pdf-parse
  if (contentType === 'application/pdf') {
    console.log(`[zotero:client] getFullText: Strategy 2 - fetching PDF file URL`);
    const fileUrl = await getAttachmentFileUrl(client, itemKey);
    if (fileUrl) {
      const text = await extractPdfText(fileUrl);
      if (text) {
        return { content: text };
      }
    }
  } else {
    console.log(`[zotero:client] getFullText: Strategy 2 skipped (contentType is not PDF: "${contentType}")`);
  }

  console.log(`[zotero:client] getFullText: all strategies failed, returning null`);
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
  const itemKey = data?.key;

  console.log(`[zotero:client] getAttachmentDetails: itemKey="${itemKey}", itemType="${itemType}"`);

  // Direct attachment - check if it's a PDF or other supported type
  if (itemType === 'attachment') {
    const contentType = data.contentType || 'application/octet-stream';
    console.log(`[zotero:client] getAttachmentDetails: direct attachment, contentType="${contentType}", key="${data.key}"`);
    return {
      key: data.key,
      contentType,
    };
  }

  // For regular items, look for child attachments
  try {
    const children = await getChildren(client, data.key);
    console.log(`[zotero:client] getAttachmentDetails: found ${children.length} children`);

    const pdfs: Array<{ key: string; contentType: string; md5: string }> = [];
    const htmls: Array<{ key: string; contentType: string; md5: string }> = [];
    const others: Array<{ key: string; contentType: string; md5: string }> = [];

    for (const child of children) {
      const childData = child?.data || child;
      if (childData.itemType === 'attachment') {
        const contentType = childData.contentType || '';
        const md5 = childData.md5 || '';

        console.log(`[zotero:client] getAttachmentDetails:   child key="${childData.key}", itemType="${childData.itemType}", contentType="${contentType}", md5="${md5}"`);

        if (contentType === 'application/pdf') {
          pdfs.push({ key: childData.key, contentType, md5 });
        } else if (contentType === 'text/html') {
          htmls.push({ key: childData.key, contentType, md5 });
        } else {
          others.push({ key: childData.key, contentType, md5 });
        }
      } else {
        console.log(`[zotero:client] getAttachmentDetails:   child key="${childData.key}", itemType="${childData.itemType}" (skipped, not attachment)`);
      }
    }

    console.log(`[zotero:client] getAttachmentDetails:   pdfs=${pdfs.length}, htmls=${htmls.length}, others=${others.length}`);

    // Return first match in priority order (sorted by md5 as proxy for size)
    const pickBest = (
      items: Array<{ key: string; contentType: string; md5: string }>
    ): ZoteroAttachmentDetails | null => {
      if (items.length === 0) return null;
      items.sort((a, b) => b.md5.localeCompare(a.md5));
      const best = { key: items[0].key, contentType: items[0].contentType };
      console.log(`[zotero:client] getAttachmentDetails:   picked best key="${best.key}", contentType="${best.contentType}"`);
      return best;
    };

    const result = pickBest(pdfs) || pickBest(htmls) || pickBest(others);
    console.log(`[zotero:client] getAttachmentDetails: result=${result ? `key="${result.key}", contentType="${result.contentType}"` : 'null'}`);
    return result;
  } catch (error: any) {
    console.warn(`[zotero:client] getAttachmentDetails: exception fetching children:`, error.message);
    return null;
  }
}