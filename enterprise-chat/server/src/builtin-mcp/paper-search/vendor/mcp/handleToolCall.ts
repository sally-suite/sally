import path from 'path';
import type { Searchers } from './searchers';
import type { ToolName } from './schemas';
import { parseToolArgs } from './schemas';
import { PaperFactory, type Paper } from '../models/Paper';
import { PaperSource, type SearchOptions } from '../platforms/PaperSource';
import { logDebug } from '../utils/Logger';

/** Directory downloads resolve against when savePath is relative (project dir or workspace root). */
const DEFAULT_BASE_DIR = process.cwd();

function isWithinRoot(resolved: string, root: string): boolean {
  return resolved === root || resolved.startsWith(root + path.sep);
}

/**
 * Resolve a download directory: relative paths are anchored to the project
 * directory (or workspace root), and the result is contained within it.
 */
function resolveSaveDir(savePath: string | undefined, baseDir: string): string {
  const raw = savePath || './downloads';
  const resolved = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(baseDir, raw);
  if (!isWithinRoot(resolved, path.resolve(baseDir))) {
    throw new Error(`savePath "${raw}" must stay within the project directory`);
  }
  return resolved;
}

/** Format a downloaded file path as project-relative (e.g. "/downloads/x.pdf") with absolute fallback info. */
function formatSavedPath(filePath: string, baseDir: string): string {
  const base = path.resolve(baseDir);
  const rel = path.relative(base, filePath).split(path.sep).join('/');
  if (rel && !rel.startsWith('..')) {
    return `/${rel} (project-relative; absolute: ${filePath})`;
  }
  return filePath;
}

function jsonTextResponse(text: string) {
  return {
    content: [
      {
        type: 'text' as const,
        text
      }
    ]
  };
}

export async function handleToolCall(
  toolNameRaw: string,
  rawArgs: unknown,
  searchers: Searchers,
  baseDirArg?: string
) {
  const toolName = toolNameRaw as ToolName;
  const args = parseToolArgs(toolName, rawArgs);
  // Per-call base directory for downloads (project dir / workspace root).
  const baseDir = baseDirArg || DEFAULT_BASE_DIR;

  switch (toolName) {
    case 'search_papers': {
      const {
        query,
        platform,
        maxResults,
        year,
        author,
        journal,
        category,
        days,
        fetchDetails,
        fieldsOfStudy,
        sortBy,
        sortOrder
      } = args;

      const results: Record<string, any>[] = [];
      const searchOptions: SearchOptions = {
        maxResults,
        year,
        author,
        journal,
        category,
        days,
        fetchDetails,
        fieldsOfStudy,
        sortBy,
        sortOrder
      };

      if (platform === 'all') {
        try {
          const platformResults = await searchers.crossref.search(query, searchOptions);
          results.push(...platformResults.map((paper: Paper) => PaperFactory.toDict(paper)));
        } catch (error) {
          logDebug('Error searching crossref:', error);
          try {
            const platformResults = await searchers.arxiv.search(query, searchOptions);
            results.push(...platformResults.map((paper: Paper) => PaperFactory.toDict(paper)));
          } catch (fallbackError) {
            logDebug('Error with arxiv fallback:', fallbackError);
          }
        }
      } else {
        const searcher = (searchers as any)[platform];
        if (!searcher) {
          throw new Error(`Unsupported platform: ${platform}`);
        }

        const platformResults = await (searcher as PaperSource).search(query, searchOptions);
        results.push(...platformResults.map((paper: Paper) => PaperFactory.toDict(paper)));
      }

      return jsonTextResponse(`Found ${results.length} papers.\n\n${JSON.stringify(results, null, 2)}`);
    }

    case 'search_arxiv': {
      const { query, maxResults, category, author, year, sortBy, sortOrder } = args;
      const results = await searchers.arxiv.search(query, {
        maxResults,
        category,
        author,
        year,
        sortBy,
        sortOrder
      });

      return jsonTextResponse(
        `Found ${results.length} arXiv papers.\n\n${JSON.stringify(
          results.map((paper: Paper) => PaperFactory.toDict(paper)),
          null,
          2
        )}`
      );
    }

    case 'search_pubmed': {
      const { query, maxResults, year, author, journal, publicationType, sortBy } = args;

      const results = await searchers.pubmed.search(query, {
        maxResults,
        year,
        author,
        journal,
        publicationType,
        sortBy
      });

      const rateStatus = searchers.pubmed.getRateLimiterStatus();
      const apiKeyStatus = searchers.pubmed.hasApiKey() ? 'configured' : 'not configured';
      const rateLimit = searchers.pubmed.hasApiKey() ? '10 requests/second' : '3 requests/second';

      return jsonTextResponse(
        `Found ${results.length} PubMed papers.\n\nAPI Status: ${apiKeyStatus} (${rateLimit})\nRate Limiter: ${rateStatus.availableTokens}/${rateStatus.maxTokens} tokens available\n\n${JSON.stringify(
          results.map((paper: Paper) => PaperFactory.toDict(paper)),
          null,
          2
        )}`
      );
    }

    case 'search_biorxiv': {
      const { query, maxResults, days, category } = args;
      const results = await searchers.biorxiv.search(query, {
        maxResults,
        days,
        category
      });

      return jsonTextResponse(
        `Found ${results.length} bioRxiv papers.\n\n${JSON.stringify(
          results.map((paper: Paper) => PaperFactory.toDict(paper)),
          null,
          2
        )}`
      );
    }

    case 'search_medrxiv': {
      const { query, maxResults, days, category } = args;
      const results = await searchers.medrxiv.search(query, {
        maxResults,
        days,
        category
      });

      return jsonTextResponse(
        `Found ${results.length} medRxiv papers.\n\n${JSON.stringify(
          results.map((paper: Paper) => PaperFactory.toDict(paper)),
          null,
          2
        )}`
      );
    }

    case 'search_semantic_scholar': {
      const { query, maxResults, year, fieldsOfStudy } = args;
      const results = await searchers.semantic.search(query, {
        maxResults,
        year,
        fieldsOfStudy
      });

      const rateStatus = searchers.semantic.getRateLimiterStatus();
      const apiKeyStatus = searchers.semantic.hasApiKey()
        ? 'configured'
        : 'not configured (using free tier)';
      const rateLimit = searchers.semantic.hasApiKey() ? '200 requests/minute' : '20 requests/minute';

      return jsonTextResponse(
        `Found ${results.length} Semantic Scholar papers.\n\nAPI Status: ${apiKeyStatus} (${rateLimit})\nRate Limiter: ${rateStatus.availableTokens}/${rateStatus.maxTokens} tokens available\n\n${JSON.stringify(
          results.map((paper: Paper) => PaperFactory.toDict(paper)),
          null,
          2
        )}`
      );
    }

    case 'search_iacr': {
      const { query, maxResults, fetchDetails } = args;
      const results = await searchers.iacr.search(query, { maxResults, fetchDetails });

      return jsonTextResponse(
        `Found ${results.length} IACR ePrint papers.\n\n${JSON.stringify(
          results.map((paper: Paper) => PaperFactory.toDict(paper)),
          null,
          2
        )}`
      );
    }

    case 'download_paper': {
      const { paperId, platform, savePath } = args;
      const resolvedSavePath = resolveSaveDir(savePath, baseDir);

      const searcher = (searchers as any)[platform];
      if (!searcher) {
        throw new Error(`Unsupported platform for download: ${platform}`);
      }

      if (!searcher.getCapabilities().download) {
        throw new Error(`Platform ${platform} does not support PDF download`);
      }

      try {
        const filePath = await searcher.downloadPdf(paperId, { savePath: resolvedSavePath });
        return jsonTextResponse(`PDF downloaded successfully to: ${formatSavedPath(filePath, baseDir)}`);
      } catch (downloadError: any) {
        // Try to provide a PDF link as fallback
        try {
          const pdfLink = await searcher.getPdfLink(paperId);
          if (pdfLink) {
            return jsonTextResponse(
              `Download failed: ${downloadError.message}\n\nYou can try downloading manually from: ${pdfLink}`
            );
          }
        } catch {
          // ignore getPdfLink errors
        }
        throw downloadError;
      }
    }

    case 'search_google_scholar': {
      const { query, maxResults, yearLow, yearHigh, author } = args;
      const results = await searchers.googlescholar.search(query, {
        maxResults,
        yearLow,
        yearHigh,
        author
      } as any);

      return jsonTextResponse(
        `Found ${results.length} Google Scholar papers.\n\n${JSON.stringify(
          results.map((paper: Paper) => PaperFactory.toDict(paper)),
          null,
          2
        )}`
      );
    }

    case 'get_paper_by_doi': {
      const { doi, platform } = args;
      const results: Record<string, any>[] = [];

      if (platform === 'all') {
        for (const [platformName, searcher] of Object.entries(searchers)) {
          if (platformName === 'wos' || platformName === 'scholar') continue;
          try {
            const paper = await (searcher as PaperSource).getPaperByDoi(doi);
            if (paper) {
              results.push(PaperFactory.toDict(paper));
            }
          } catch (error) {
            logDebug(`Error getting paper by DOI from ${platformName}:`, error);
          }
        }
      } else {
        const searcher = (searchers as any)[platform];
        if (!searcher) {
          throw new Error(`Unsupported platform: ${platform}`);
        }
        const paper = await searcher.getPaperByDoi(doi);
        if (paper) {
          results.push(PaperFactory.toDict(paper));
        }
      }

      if (results.length === 0) {
        return jsonTextResponse(`No paper found with DOI: ${doi}`);
      }
      return jsonTextResponse(`Found ${results.length} paper(s) with DOI ${doi}:\n\n${JSON.stringify(results, null, 2)}`);
    }

    case 'search_scihub': {
      const { doiOrUrl, downloadPdf, savePath } = args;
      const resolvedSavePath = resolveSaveDir(savePath, baseDir);

      const results = await searchers.scihub.search(doiOrUrl);
      if (results.length === 0) {
        return jsonTextResponse(`No paper found on Sci-Hub for: ${doiOrUrl}`);
      }

      const paper = results[0];
      let responseText = `Found paper on Sci-Hub:\n\n${JSON.stringify(PaperFactory.toDict(paper), null, 2)}`;

      if (downloadPdf && paper.pdfUrl) {
        try {
          const filePath = await searchers.scihub.downloadPdf(doiOrUrl, { savePath: resolvedSavePath });
          responseText += `\n\nPDF downloaded successfully to: ${formatSavedPath(filePath, baseDir)}`;
        } catch (downloadError: any) {
          responseText += `\n\nFailed to download PDF: ${downloadError.message}`;
        }
      }

      return jsonTextResponse(responseText);
    }

    case 'check_scihub_mirrors': {
      const { forceCheck } = args;

      if (forceCheck) {
        await searchers.scihub.forceHealthCheck();
      }
      const mirrorStatus = searchers.scihub.getMirrorStatus();
      return jsonTextResponse(`Sci-Hub Mirror Status:\n\n${JSON.stringify(mirrorStatus, null, 2)}`);
    }

    case 'search_crossref': {
      const { query, maxResults, year, author, sortBy, sortOrder } = args;
      const results = await searchers.crossref.search(query, {
        maxResults,
        year,
        author,
        sortBy,
        sortOrder
      });

      return jsonTextResponse(
        `Found ${results.length} Crossref papers.\n\n${JSON.stringify(
          results.map((paper: Paper) => PaperFactory.toDict(paper)),
          null,
          2
        )}`
      );
    }

    case 'get_platform_status': {
      const { validate } = args;
      const statusInfo: any[] = [];

      for (const [platformName, searcher] of Object.entries(searchers)) {
        if (platformName === 'wos' || platformName === 'scholar') continue;

        const capabilities = (searcher as PaperSource).getCapabilities();
        const hasApiKey = (searcher as PaperSource).hasApiKey();

        let apiKeyStatus = 'not_required';
        if (capabilities.requiresApiKey) {
          if (hasApiKey) {
            if (validate) {
              try {
                const isValid = await (searcher as PaperSource).validateApiKey();
                apiKeyStatus = isValid ? 'valid' : 'invalid';
              } catch {
                apiKeyStatus = 'unknown';
              }
            } else {
              apiKeyStatus = 'configured';
            }
          } else {
            apiKeyStatus = 'missing';
          }
        }

        let additionalInfo: any = {};
        if (platformName === 'scihub') {
          const mirrorStatus = searchers.scihub.getMirrorStatus();
          additionalInfo = {
            mirrorCount: mirrorStatus.length,
            workingMirrors: mirrorStatus.filter(m => m.status === 'Working').length
          };
        }

        statusInfo.push({
          platform: platformName,
          baseUrl: (searcher as PaperSource).getBaseUrl(),
          capabilities,
          apiKeyStatus,
          ...additionalInfo
        });
      }

      return jsonTextResponse(`Platform Status:\n\n${JSON.stringify(statusInfo, null, 2)}`);
    }

    default:
      throw new Error(`Unknown tool: ${toolNameRaw}`);
  }
}
