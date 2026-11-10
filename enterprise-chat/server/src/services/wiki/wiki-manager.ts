/**
 * wiki-manager.ts — Wiki Core Orchestrator
 *
 * Coordinates the entire Wiki build pipeline:
 *   Scan files → Parse → Build prompts → Call LLM → Write to wiki/
 *
 * All path operations are performed under the project root's wiki/ directory.
 * Internal links use Obsidian-compatible [[page name]] format.
 */

import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { parseFile } from './file-parser';
import {
    callLLM,
    parseOperations,
    parseOperationsWithRetry,
    parseLintReport,
    WikiOperation,
    LintReport,
    buildIngestPrompt,
    buildUpdatePrompt,
    buildLintPrompt,
    buildSynthesisPrompt,
} from './llm-client';
import { WIKI_SYSTEM_PROMPT } from './wiki-schema';

// ─── Constants ──────────────────────────────────────────────────
const WIKI_DIR = 'wiki';
const CACHE_DIR = 'cache';
const STATE_FILE = 'wiki-state.json';
const CHUNK_SIZE = 30_000; // Long document chunk size (characters)

// ─── Directory Paths ────────────────────────────────────────────

function wikiPath(projectRoot: string): string {
    return path.join(projectRoot, WIKI_DIR);
}

function cachePath(projectRoot: string): string {
    return path.join(wikiPath(projectRoot), CACHE_DIR);
}

function statePath(projectRoot: string): string {
    return path.join(wikiPath(projectRoot), STATE_FILE);
}

// ─── Types ──────────────────────────────────────────────────────

export interface WikiListResult {
    index: Array<{ path: string; title: string }>;
    entities: Array<{ path: string; title: string }>;
    concepts: Array<{ path: string; title: string }>;
    synthesis: Array<{ path: string; title: string }>;
    stats: {
        totalPages: number;
        lastUpdate: string;
        pendingFiles: number;
    };
}

export interface IngestProgressEvent {
    phase: 'parsing' | 'llm' | 'writing' | 'complete' | 'error';
    message: string;
    file?: string;
    progress?: string;
    newPages?: string[];
    updatedPages?: string[];
    error?: string;
}

export interface SearchResult {
    path: string;
    title: string;
    relevance: number;
    matched_terms: string[];
    confidence: string;
    page_type: string;
    excerpt: string;
}

export interface RelatedPage {
    path: string;
    title: string;
    depth: number;
    excerpt: string;
}

export interface WikiGraphNode {
    path: string;
    title: string;
    type: 'entities' | 'concepts' | 'synthesis' | 'root';
    degree: number;
}

export interface WikiGraphEdge {
    source: string;
    target: string;
}

export interface WikiGraphResult {
    nodes: WikiGraphNode[];
    edges: WikiGraphEdge[];
}

// ═══════════════════════════════════════════════════════════════
//  WikiManager Class
// ═══════════════════════════════════════════════════════════════

export class WikiManager {
    private projectRoot: string;

    constructor(projectRoot: string) {
        this.projectRoot = projectRoot;
    }

    // ─── Initialization ──────────────────────────────────────

    /**
     * Initializes the wiki/ directory structure.
     */
    init(): void {
        const wRoot = wikiPath(this.projectRoot);
        const dirs = [
            wRoot,
            path.join(wRoot, 'entities'),
            path.join(wRoot, 'concepts'),
            path.join(wRoot, 'synthesis'),
            cachePath(this.projectRoot),
        ];

        for (const dir of dirs) {
            fs.mkdirSync(dir, { recursive: true });
        }

        // Create index.md
        const indexFile = path.join(wRoot, 'index.md');
        if (!fs.existsSync(indexFile)) {
            fs.writeFileSync(
                indexFile,
                '# Wiki Index\n\n' +
                '> Auto-maintained by Wiki, do not modify manually\n\n' +
                '## Entities\n\n' +
                '## Concepts\n\n' +
                '## Synthesis\n',
                'utf-8',
            );
        }

        // Create log.md
        const logFile = path.join(wRoot, 'log.md');
        if (!fs.existsSync(logFile)) {
            const today = new Date().toISOString().split('T')[0];
            fs.writeFileSync(
                logFile,
                '# Wiki Operation Log\n\n' +
                '| Date | Operation | Source | Description |\n' +
                '|------|-----------|--------|-------------|\n' +
                `| ${today} | init | — | Initialized |\n`,
                'utf-8',
            );
        }
    }

    /**
     * Checks if the wiki has been initialized.
     */
    isInitialized(): boolean {
        const indexFile = path.join(wikiPath(this.projectRoot), 'index.md');
        return fs.existsSync(indexFile);
    }

    // ─── Ingest Files ──────────────────────────────────────────

    /**
     * Ingests files into the Wiki.
     * Returns an AsyncGenerator that yields progress events (for SSE push).
     *
     * @param filePaths - Array of file paths relative to the project root (e.g. '/readme.md')
     */
    async *ingest(filePaths: string[], provider?: string, model?: string, shouldContinue?: () => boolean): AsyncGenerator<IngestProgressEvent> {
        const _shouldContinue = shouldContinue || (() => true);

        // Collect changed files
        const changedFiles = this.findChangedFiles(filePaths);
        if (changedFiles.length === 0) {
            yield { phase: 'complete', message: 'No new or changed files, Wiki is up to date.' };
            return;
        }

        yield {
            phase: 'parsing',
            message: `${changedFiles.length} files to process`,
            progress: `0/${changedFiles.length}`,
        };

        for (let i = 0; i < changedFiles.length; i++) {
            if (!_shouldContinue()) break;
            const relPath = changedFiles[i];
            const absPath = path.join(this.projectRoot, relPath.replace(/^\//, ''));
            const fileName = path.basename(relPath);

            yield {
                phase: 'parsing',
                message: `Parsing: ${fileName}`,
                file: relPath,
                progress: `${i + 1}/${changedFiles.length}`,
            };

            // Parse file
            const { text, fileType } = await parseFile(absPath, cachePath(this.projectRoot));
            if (!text || text.trim().length < 10) {
                    yield {
                        phase: 'parsing',
                        message: `⚠️ Skipped empty: ${fileName}`,
                        file: relPath,
                        progress: `${i + 1}/${changedFiles.length}`,
                    };
                continue;
            }

            // Read current Wiki index (index-driven, don't read full pages)
            const indexContent = this.readIndexContent();

            // Chunk large files
            const chunks = splitChunks(text, CHUNK_SIZE);
            const allOperations: WikiOperation[] = [];

            for (let chunkIdx = 0; chunkIdx < chunks.length; chunkIdx++) {
                const chunkLabel = chunks.length > 1
                    ? `ingest ${fileName} chunk ${chunkIdx + 1}/${chunks.length}`
                    : `ingest ${fileName}`;

                yield {
                    phase: 'llm',
                    message: chunks.length > 1
                        ? `Processing ${fileName} (${chunkIdx + 1}/${chunks.length})...`
                        : `Extracting: ${fileName}...`,
                    file: relPath,
                    progress: `${i + 1}/${changedFiles.length}`,
                };

                // Build prompt (index-driven, no existing page content passed)
                const userPrompt = buildIngestPrompt(
                    relPath,
                    fileName,
                    chunks[chunkIdx],
                    indexContent,
                    chunkIdx,
                    chunks.length,
                );

                // Call LLM
                let response: string;
                try {
                    response = await callLLM(provider || '', model || '', WIKI_SYSTEM_PROMPT, userPrompt, chunkLabel);
                } catch (error: any) {
                    yield {
                        phase: 'error',
                        message: `LLM failed: ${error.message}`,
                        file: relPath,
                        error: error.message,
                    };
                    continue;
                }

                // Parse operations (auto-repair on first failure)
                let ops: WikiOperation[];
                let wasRepaired = false;
                try {
                    const result = await parseOperationsWithRetry(
                        response,
                        provider || '',
                        model || '',
                        WIKI_SYSTEM_PROMPT,
                        userPrompt,
                        chunkLabel,
                    );
                    ops = result.operations;
                    wasRepaired = result.wasRepaired;
                } catch (parseErr: any) {
                    // Save debug log
                    const debugFile = path.join(wikiPath(this.projectRoot), 'debug_last_response.txt');
                    fs.writeFileSync(debugFile, response, 'utf-8');

                    yield {
                        phase: 'error',
                        message: `JSON parse failed (LLM repair attempted): ${parseErr.message}`,
                        file: relPath,
                        error: 'parse error',
                    };
                    continue;
                }

                if (wasRepaired) {
                    yield {
                        phase: 'parsing',
                        message: `⚠️ JSON auto-repaired (${fileName})`,
                        file: relPath,
                        progress: `${i + 1}/${changedFiles.length}`,
                    };
                }

                allOperations.push(...ops);
            }

            // ═══ Phase 2: 1:1 precise merge for update operations ═══
            const finalOperations: WikiOperation[] = [];
            let updateCount = 0;

            for (const op of allOperations) {
                if (op.action === 'update' && op.path && !op.content) {
                    // Existing page, needs Phase 2 merge
                    const existingContent = this.readPageSafe(op.path);
                    if (!existingContent) {
                        // Page does not exist — convert to create
                        console.warn(`[wiki] Update target page not found: ${op.path}, converting to create`);
                        op.action = 'create';
                        // Still need LLM to generate content, using file text as context
                        try {
                            const mergePrompt = buildUpdatePrompt(
                                relPath, fileName, text, op.path,
                                `# ${op.title || op.path}\n\n(New page, pending creation)`,
                            );
                            const mergeResp = await callLLM(provider || '', model || '', WIKI_SYSTEM_PROMPT, mergePrompt, `create-from-update ${op.path}`);
                            const mergeOps = parseOperations(mergeResp);
                            const merged = mergeOps.find(o => o.path === op.path && o.content);
                            if (merged) {
                                op.content = merged.content;
                            }
                        } catch (e: any) {
                            console.warn(`[wiki] Phase 2 update failed: ${op.path} — ${e.message}`);
                        }
                    } else {
                        yield {
                            phase: 'llm',
                            message: `Merging: ${op.path}...`,
                            file: relPath,
                            progress: `${i + 1}/${changedFiles.length}`,
                        };

                        try {
                            const mergePrompt = buildUpdatePrompt(
                                relPath, fileName, text, op.path, existingContent,
                            );
                            const mergeResp = await callLLM(
                                provider || '', model || '',
                                WIKI_SYSTEM_PROMPT,
                                mergePrompt,
                                `merge ${fileName} → ${op.path}`,
                            );
                            const mergeOps = parseOperations(mergeResp);
                            const merged = mergeOps.find(o => o.path === op.path && o.content);
                            if (merged) {
                                op.content = merged.content;
                                updateCount++;
                            } else {
                                console.warn(`[wiki] Phase 2 update has no valid content: ${op.path}`);
                            }

                            // Merge update_index log_entry
                            const mergeIndex = mergeOps.find(o => o.action === 'update_index' && o.log_entry);
                            if (mergeIndex) {
                                const existingIndex = finalOperations.find(o => o.action === 'update_index');
                                if (existingIndex) {
                                    existingIndex.log_entry = (existingIndex.log_entry || '') + '; ' + mergeIndex.log_entry;
                                } else {
                                    finalOperations.push(mergeIndex);
                                }
                            }
                        } catch (e: any) {
                            console.warn(`[wiki] Phase 2 update LLM failed: ${op.path} — ${e.message}`);
                        }
                    }
                    finalOperations.push(op);
                } else {
                    finalOperations.push(op);
                }
            }

            // Apply operations
            yield {
                phase: 'writing',
                message: `Writing: ${fileName}...`,
                file: relPath,
                progress: `${i + 1}/${changedFiles.length}`,
            };

            const result = this.applyOperations(finalOperations);

            // Update state
            this.markProcessed(relPath);

            yield {
                phase: 'complete',
                message: `Done: ${fileName} → ${result.created} created, ${result.updated} updated`,
                file: relPath,
                progress: `${i + 1}/${changedFiles.length}`,
                newPages: result.createdPages,
                updatedPages: result.updatedPages,
            };
        }

        yield { phase: 'complete', message: `Ingest complete, ${changedFiles.length} files processed` };
    }

    // ─── Remove Files ──────────────────────────────────────────

    /**
     * Removes knowledge related to the specified files from the Wiki.
     *
     * Scans all wiki pages for source references ("Source References" section),
     * and removes knowledge without calling LLM:
     *   - If a page only references the removed file → delete the page
     *   - If a page references multiple sources → remove only that file's reference line
     */
    remove(filePaths: string[], _provider?: string, _model?: string): { removed: string[]; updated: string[] } {
        const wRoot = wikiPath(this.projectRoot);
        const allPages = this.readAllWikiPages();
        const removed: string[] = [];
        const updated: string[] = [];

        // Read current index.md for later mutation
        const indexFile = path.join(wRoot, 'index.md');
        let indexContent = fs.existsSync(indexFile)
            ? fs.readFileSync(indexFile, 'utf-8')
            : '# Wiki Index\n\n> Auto-maintained by Wiki, do not modify manually\n\n## Entities\n\n## Concepts\n\n## Synthesis\n';

        const pagesToDelete = new Set<string>();
        // Track effective page content (updated in-place as references are stripped)
        const effectiveContent = new Map(Object.entries(allPages));

        for (const filePathToRemove of filePaths) {
            const normalizedPath = filePathToRemove.startsWith('/')
                ? filePathToRemove
                : '/' + filePathToRemove;

            // Iterate over a snapshot of keys since effectiveContent may mutate during loop
            for (const [pageRelPath, pageContent] of Array.from(effectiveContent.entries())) {
                // Find all source reference lines: - `/path/to/file`: description
                const sourceLineRegex = /^- `(\/[^`]+)`\s*:?\s*(.*)$/gm;
                const sourceRefs: Array<{ fullLine: string; filePath: string }> = [];
                let match: RegExpExecArray | null;
                while ((match = sourceLineRegex.exec(pageContent)) !== null) {
                    sourceRefs.push({ fullLine: match[0], filePath: match[1] });
                }

                const matchingRef = sourceRefs.find(ref => ref.filePath === normalizedPath);
                if (!matchingRef) continue;

                if (sourceRefs.length === 1) {
                    // Only source is the file being removed → delete entire page
                    pagesToDelete.add(pageRelPath);
                    effectiveContent.delete(pageRelPath);
                } else {
                    // Multiple sources → remove only the matching reference line
                    const newContent = pageContent
                        .split('\n')
                        .filter(line => line.trim() !== matchingRef.fullLine.trim())
                        .join('\n');
                    effectiveContent.set(pageRelPath, newContent);
                    // If this page already had a pending update, the latest content wins
                    if (!removed.includes(pageRelPath) && !updated.includes(pageRelPath)) {
                        updated.push(pageRelPath);
                    }
                }
            }

            // Remove state tracking for the source file
            this.unmarkProcessed(filePathToRemove);
        }

        // ── Apply page deletions ──
        for (const pageRelPath of pagesToDelete) {
            const fullPath = path.join(wRoot, pageRelPath);
            if (fs.existsSync(fullPath)) {
                fs.unlinkSync(fullPath);
                removed.push(pageRelPath);
            }

            // Remove [[page name]] entry from index.md
            const pageName = path.basename(pageRelPath, '.md');
            const entryRegex = new RegExp(
                `\\[\\[${escapeRegex(pageName)}(\\|[^\\]]+)?\\]\\]\\s*[—\\-]\\s*.+`,
                'g',
            );
            indexContent = indexContent.replace(entryRegex, '');
        }

        // ── Apply page updates (strip reference lines) ──
        for (const pageRelPath of Object.keys(Object.fromEntries(effectiveContent))) {
            // Skip pages already deleted
            if (pagesToDelete.has(pageRelPath)) continue;
            const newContent = effectiveContent.get(pageRelPath)!;
            const originalContent = allPages[pageRelPath];
            if (newContent !== originalContent) {
                const fullPath = path.join(wRoot, pageRelPath);
                fs.writeFileSync(fullPath, newContent, 'utf-8');
                // Ensure page is in updated list (may have been added above already)
                if (!updated.includes(pageRelPath) && !removed.includes(pageRelPath)) {
                    updated.push(pageRelPath);
                }
            }
        }

        // ── Write updated index.md ──
        // Clean up empty lines
        indexContent = indexContent.replace(/\n{3,}/g, '\n\n');
        fs.writeFileSync(indexFile, indexContent, 'utf-8');

        // ── Append log.md ──
        const today = new Date().toISOString().split('T')[0];
        const logFile = path.join(wRoot, 'log.md');
        let logContent = fs.existsSync(logFile)
            ? fs.readFileSync(logFile, 'utf-8')
            : '# Wiki Operation Log\n\n| Date | Operation | Source | Description |\n|------|-----------|--------|-------------|\n';
        logContent += `| ${today} | remove | ${filePaths.join(', ')} | Removed ${removed.length} pages, updated ${updated.length} |\n`;
        fs.writeFileSync(logFile, logContent, 'utf-8');

        return { removed, updated };
    }

    // ─── Read Wiki ────────────────────────────────────────────

    /**
     * Reads a specific Wiki page content.
     */
    readPage(pagePath: string): string {
        const fullPath = path.join(wikiPath(this.projectRoot), pagePath);
        if (!fs.existsSync(fullPath)) {
            throw new Error(`Wiki page not found: ${pagePath}`);
        }
        return fs.readFileSync(fullPath, 'utf-8');
    }

    /**
     * Lists the Wiki structure.
     */
    list(): WikiListResult {
        const wRoot = wikiPath(this.projectRoot);

        const scanDir = (dir: string): Array<{ path: string; title: string }> => {
            const fullDir = path.join(wRoot, dir);
            if (!fs.existsSync(fullDir)) return [];
            return fs.readdirSync(fullDir)
                .filter((f) => f.endsWith('.md'))
                .map((f) => {
                    const p = path.join(dir, f);
                    const content = fs.readFileSync(path.join(wRoot, p), 'utf-8');
                    const titleMatch = content.match(/^#\s+(.+)/m);
                    return { path: p, title: titleMatch?.[1] || f.replace('.md', '') };
                });
        };

        // Parse index.md entries
        // Match: [[page name]] — description text
        const indexEntries: Array<{ path: string; title: string }> = [];
        if (this.isInitialized()) {
            const indexContent = this.readIndexContent();
            const linkRegex = /\[\[([^\]]+)\]\]\s*[—\-]\s*(.+)/g;
            let match;
            while ((match = linkRegex.exec(indexContent)) !== null) {
                const pageName = match[1]; // e.g. "AuthService" or "TransformerModel|Transformer Model"
                const displayName = pageName.includes('|') ? pageName.split('|')[0] : pageName;
                const desc = match[2];
                // Find the actual file path
                const resolvedPath = this.resolveWikiLink(displayName);
                if (resolvedPath) {
                    indexEntries.push({ path: resolvedPath, title: desc });
                } else {
                    // When unable to resolve, look under entities and concepts
                    const wRoot = wikiPath(this.projectRoot);
                    for (const subdir of ['entities', 'concepts', 'synthesis']) {
                        const candidate = path.join(wRoot, subdir, `${displayName}.md`);
                        if (fs.existsSync(candidate)) {
                            indexEntries.push({ path: path.join(subdir, `${displayName}.md`), title: desc });
                            break;
                        }
                    }
                }
            }
        }

        const entities = scanDir('entities');
        const concepts = scanDir('concepts');
        const synthesis = scanDir('synthesis');
        const totalPages = entities.length + concepts.length + synthesis.length;

        // Calculate pending files
        const rawFiles = this.getAllProjectFiles();
        const hashes = this.loadState();
        const pendingFiles = rawFiles.filter((f) => {
            const absPath = path.join(this.projectRoot, f.replace(/^\//, ''));
            const fhash = fileHash(absPath);
            return hashes[f] !== fhash;
        }).length;

        return {
            index: indexEntries,
            entities,
            concepts,
            synthesis,
            stats: {
                totalPages,
                lastUpdate: this.getLastUpdateTime(),
                pendingFiles,
            },
        };
    }

    /**
     * Exports all Wiki pages merged into a single string.
     */
    exportAll(): string {
        const wRoot = wikiPath(this.projectRoot);
        const output: string[] = ['# Wiki Full Export\n'];

        const walkDir = (dir: string) => {
            const fullDir = path.join(wRoot, dir);
            if (!fs.existsSync(fullDir)) return;
            for (const file of fs.readdirSync(fullDir)) {
                if (!file.endsWith('.md')) continue;
                const p = path.join(dir, file);
                const content = fs.readFileSync(path.join(wRoot, p), 'utf-8');
                output.push(`\n\n---\n\n## ${p}\n\n${content}`);
            }
        };

        walkDir('');
        walkDir('entities');
        walkDir('concepts');
        walkDir('synthesis');

        return output.join('\n');
    }

    // ─── Lint ─────────────────────────────────────────────────

    /**
     * Checks Wiki quality.
     */
    async lint(provider?: string, model?: string): Promise<LintReport | null> {
        const indexContent = this.readIndexContent();
        const allPagesContent = this.readAllWikiPagesAsString();

        const userPrompt = buildLintPrompt(indexContent, allPagesContent);
        const response = await callLLM(provider || '', model || '', WIKI_SYSTEM_PROMPT, userPrompt, 'lint');

        return parseLintReport(response);
    }

    // ─── Synthesis ────────────────────────────────────────────

    /**
     * Generates a cross-document comprehensive analysis.
     */
    async synthesis(topic: string, provider?: string, model?: string): Promise<{ created: number; updated: number }> {
        const allWikiContent = this.readAllWikiPagesAsString();

        const userPrompt = buildSynthesisPrompt(topic, allWikiContent);
        const response = await callLLM(provider || '', model || '', WIKI_SYSTEM_PROMPT, userPrompt, 'synthesis');
        const ops = parseOperations(response);

        return this.applyOperations(ops);
    }

    // ─── Search (real-time BM25) ──────────────────────────────

    /**
     * Real-time BM25 full-text search.
     * Scans all .md files under wiki/ directly and computes BM25 scores in real-time.
     * No pre-built index required; search results are always up-to-date.
     */
    search(query: string, topK: number = 6): SearchResult[] {
        const qTerms = tokenize(query);
        console.log(`[wiki search] query="${query}" tokens:`, qTerms);
        if (qTerms.length === 0) {
            console.log(`[wiki search] no query tokens generated`);
            return [];
        }

        const pages = this.readAllWikiPages(); // { relativePath: content }
        const entries = Object.entries(pages);
        console.log(`[wiki search] total wiki pages: ${entries.length}`);
        if (entries.length === 0) {
            console.log(`[wiki search] no wiki pages found`);
            return [];
        }

        // Print first 100 chars of first 2 pages to confirm file content is readable
        for (let i = 0; i < Math.min(2, entries.length); i++) {
            const [p, c] = entries[i];
            console.log(`[wiki search] page[${i}]: ${p}, preview: "${c.slice(0, 100).replace(/\n/g, '\\n')}"`);
        }

        // 1) Tokenize each document, compute TF
        const docTokens: { path: string; content: string; tf: Record<string, number>; totalTerms: number }[] = [];
        let totalDocs = 0;

        for (const [relPath, content] of entries) {
            const tokens = tokenize(content);
            if (tokens.length === 0) continue;
            const tf: Record<string, number> = {};
            for (const t of tokens) {
                tf[t] = (tf[t] || 0) + 1;
            }
            docTokens.push({ path: relPath, content, tf, totalTerms: tokens.length });
            totalDocs++;
        }

        if (docTokens.length === 0) {
            console.log(`[wiki search] no documents after tokenization`);
            return [];
        }

        // 2) Compute IDF (only for the document set containing query terms)
        const avgDl = docTokens.reduce((s, d) => s + d.totalTerms, 0) / docTokens.length;
        const idf: Record<string, number> = {};

        for (const term of qTerms) {
            const df = docTokens.filter(d => d.tf[term]).length;
            console.log(`[wiki search] term="${term}" df=${df} totalDocs=${totalDocs}`);
            if (df === 0) continue;
            idf[term] = Math.log(1 + (totalDocs - df + 0.5) / (df + 0.5));
        }

        console.log(`[wiki search] idf keys:`, Object.keys(idf));
        if (Object.keys(idf).length === 0) {
            console.log(`[wiki search] no query terms found in any document`);
            // Print first 20 tokens present in docs to aid debugging
            const allTokens = new Set<string>();
            for (const d of docTokens) {
                for (const t of Object.keys(d.tf)) allTokens.add(t);
            }
            const sampleTokens = Array.from(allTokens).slice(0, 20);
            console.log(`[wiki search] sample tokens from docs:`, sampleTokens);
            return [];
        }

        // 3) BM25 scoring
        const k1 = 1.2;
        const b = 0.75;

        const scored = docTokens
            .map(d => {
                let score = 0;
                const matched: string[] = [];
                for (const term of qTerms) {
                    if (!(term in idf)) continue;
                    const f = d.tf[term] || 0;
                    if (f > 0) matched.push(term);
                    score += idf[term] * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * d.totalTerms / avgDl)));
                }
                return { path: d.path, content: d.content, score, matched };
            })
            .filter(s => s.score > 0)
            .sort((a, b) => b.score - a.score)
            .slice(0, topK);

        // 4) Extract title + excerpt
        return scored.map(s => {
            const titleM = s.content.match(/^#\s+(.+)/m);
            const title = titleM ? titleM[1].trim() : s.path.replace(/\.md$/, '').split('/').pop() || s.path;
            const excerpt = s.content
                .split('\n')
                .filter(l => l.trim() && !l.startsWith('#') && !l.startsWith('**'))
                .join(' ')
                .slice(0, 200);
            return {
                path: s.path,
                title,
                relevance: parseFloat(s.score.toFixed(2)),
                matched_terms: s.matched,
                confidence: 'medium',
                page_type: '',
                excerpt,
            };
        });
    }

    // ─── Get Related ([[link]] graph traversal) ────────────────

    /**
     * Starting from the specified page, BFS traverses the [[page name]] graph,
     * returning all related pages within N hops.
     * Uses resolveWikiLink to resolve [[page name]] into actual file paths.
     */
    getRelated(pagePath: string, depth: number = 1): { root: string; depth: number; pages: RelatedPage[]; total: number } {
        const visited = new Set<string>();
        const result: RelatedPage[] = [];

        const bfs = (p: string, currentDepth: number) => {
            if (visited.has(p) || currentDepth > depth) return;
            visited.add(p);
            const content = this.readPageSafe(p);
            if (!content) return;
            const titleM = content.match(/^#\s+(.+)/m);
            result.push({
                path: p,
                title: titleM ? titleM[1].trim() : p,
                depth: currentDepth,
                excerpt: content.split('\n')
                    .filter((l: string) => l.trim() && !l.startsWith('#') && !l.startsWith('**'))
                    .join(' ').slice(0, 150),
            });
            // Continue traversing sub-links: extract names from [[page name]] and resolve to actual paths
            for (const linkName of extractWikiLinks(content)) {
                const resolved = this.resolveWikiLink(linkName);
                if (resolved) {
                    bfs(resolved, currentDepth + 1);
                }
            }
        };

        bfs(pagePath, 0);
        return { root: pagePath, depth, pages: result, total: result.length };
    }

    // ─── Get Graph (whole-wiki [[link]] graph) ─────────────────

    /**
     * Builds the full knowledge graph of the Wiki:
     * nodes = pages, edges = [[page name]] links between pages.
     */
    getGraph(): WikiGraphResult {
        const pages = this.readAllWikiPages();
        const nodes: WikiGraphNode[] = [];
        const degree = new Map<string, number>();
        const edgeSet = new Set<string>();
        const edges: WikiGraphEdge[] = [];

        const typeOf = (p: string): WikiGraphNode['type'] => {
            if (p.startsWith('entities/')) return 'entities';
            if (p.startsWith('concepts/')) return 'concepts';
            if (p.startsWith('synthesis/')) return 'synthesis';
            return 'root';
        };

        for (const [p, content] of Object.entries(pages)) {
            const titleM = content.match(/^#\s+(.+)/m);
            nodes.push({
                path: p,
                title: titleM?.[1]?.trim() || p.replace(/\.md$/, '').split('/').pop() || p,
                type: typeOf(p),
                degree: 0,
            });
        }

        for (const [p, content] of Object.entries(pages)) {
            for (const linkName of extractWikiLinks(content)) {
                const resolved = this.resolveWikiLink(linkName);
                if (!resolved || resolved === p || !pages[resolved]) continue;
                const key = `${p}->${resolved}`;
                if (edgeSet.has(key)) continue;
                edgeSet.add(key);
                edges.push({ source: p, target: resolved });
                degree.set(p, (degree.get(p) || 0) + 1);
                degree.set(resolved, (degree.get(resolved) || 0) + 1);
            }
        }

        for (const node of nodes) {
            node.degree = degree.get(node.path) || 0;
        }

        return { nodes, edges };
    }

    // ─── Add Note (append research note) ──────────────────────

    /**
     * Appends an Agent research note to a Wiki page (append only, no overwrite).
     */
    addNote(pagePath: string, note: string, source: string = ''): { success: boolean; path: string; appended_chars: number } {
        const full = path.join(wikiPath(this.projectRoot), pagePath);
        if (!fs.existsSync(full)) {
            throw new Error(`Wiki page not found: ${pagePath}, please confirm the path via wiki search`);
        }
        const today = new Date().toISOString().slice(0, 10);
        const appendix = `\n\n---\n\n## 🤖 Agent Research Note (${today})\n\n${note}` +
            (source ? `\n\n**Reference Source**: ${source}` : '');
        fs.appendFileSync(full, appendix, 'utf-8');
        return { success: true, path: pagePath, appended_chars: appendix.length };
    }

    // ═══════════════════════════════════════════════════════════
    //  Internal Methods
    // ═══════════════════════════════════════════════════════════

    /**
     * Reads the index.md content.
     */
    private readIndexContent(): string {
        const file = path.join(wikiPath(this.projectRoot), 'index.md');
        if (!fs.existsSync(file)) return '';
        return fs.readFileSync(file, 'utf-8');
    }

    /**
     * Safely reads a Wiki page, returning null if it doesn't exist.
     */
    private readPageSafe(pagePath: string): string | null {
        const fullPath = path.join(wikiPath(this.projectRoot), pagePath);
        if (!fs.existsSync(fullPath)) return null;
        try {
            return fs.readFileSync(fullPath, 'utf-8');
        } catch {
            return null;
        }
    }

    /**
     * Reads all Wiki page contents (excluding index.md and log.md).
     */
    private readAllWikiPages(): Record<string, string> {
        const wRoot = wikiPath(this.projectRoot);
        const pages: Record<string, string> = {};

        const walk = (dir: string) => {
            const fullDir = path.join(wRoot, dir);
            if (!fs.existsSync(fullDir)) return;
            for (const file of fs.readdirSync(fullDir)) {
                if (!file.endsWith('.md')) continue;
                if (file === 'index.md' || file === 'log.md') continue;
                const rel = dir ? path.join(dir, file) : file;
                pages[rel] = fs.readFileSync(path.join(wRoot, rel), 'utf-8');
            }
        };

        walk('');
        walk('entities');
        walk('concepts');
        walk('synthesis');

        return pages;
    }

    /**
     * Resolves [[page name]] to actual file path.
     * Searches under entities/, concepts/, synthesis/ for the filename; requires global uniqueness.
     */
    public resolveWikiLink(pageName: string): string | null {
        const wRoot = wikiPath(this.projectRoot);
        // First try exact match
        for (const subdir of ['entities', 'concepts', 'synthesis']) {
            const candidate = path.join(wRoot, subdir, `${pageName}.md`);
            if (fs.existsSync(candidate)) {
                return path.join(subdir, `${pageName}.md`);
            }
        }
        // Exact match failed, try sanitized version (fallback for LLM not following filename conventions)
        const sanitized = pageName.replace(/[()\s:?"<>|]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
        if (sanitized !== pageName) {
            for (const subdir of ['entities', 'concepts', 'synthesis']) {
                const candidate = path.join(wRoot, subdir, `${sanitized}.md`);
                if (fs.existsSync(candidate)) {
                    return path.join(subdir, `${sanitized}.md`);
                }
            }
        }
        return null;
    }

    /**
     * Reads all Wiki pages merged into a single string.
     */
    private readAllWikiPagesAsString(): string {
        const pages = this.readAllWikiPages();
        return Object.entries(pages)
            .map(([path, content]) => `### ${path}\n${content}`)
            .join('\n\n---\n');
    }

    /**
     * Ingests all project files into the Wiki.
     * Automatically scans the project directory for all non-hidden, non-wiki files and processes new/changed files.
     */
    async *ingestAll(provider?: string, model?: string, shouldContinue?: () => boolean): AsyncGenerator<IngestProgressEvent> {
        const allFiles = this.getAllProjectFiles();
        if (allFiles.length === 0) {
            yield { phase: 'complete', message: 'No files in project' };
            return;
        }
        yield* this.ingest(allFiles, provider, model, shouldContinue);
    }

    /**
     * Gets the list of processed source file paths (from wiki-state.json).
     * Can be used on the frontend to mark which files are already in the Wiki.
     */
    getProcessedFiles(): string[] {
        return Object.keys(this.loadState());
    }

    /**
     * Gets all project files (used for one-click build and pending file calculation).
     * Skips hidden files/directories and the wiki directory.
     */
    private getAllProjectFiles(): string[] {
        const files: string[] = [];
        const walk = (dir: string) => {
            let items: fs.Dirent[];
            try {
                items = fs.readdirSync(dir, { withFileTypes: true });
            } catch {
                return;
            }
            for (const item of items) {
                if (item.name.startsWith('.')) continue;
                if (item.name === WIKI_DIR && item.isDirectory()) continue;
                const fullPath = path.join(dir, item.name);
                const relPath = '/' + path.relative(this.projectRoot, fullPath);
                if (item.isDirectory()) {
                    walk(fullPath);
                } else {
                    files.push(relPath);
                }
            }
        };
        walk(this.projectRoot);
        return files;
    }

    /**
     * Gets the last update time.
     */
    private getLastUpdateTime(): string {
        const logFile = path.join(wikiPath(this.projectRoot), 'log.md');
        if (!fs.existsSync(logFile)) return 'never';
        try {
            const stat = fs.statSync(logFile);
            return new Date(stat.mtimeMs).toISOString();
        } catch {
            return 'unknown';
        }
    }

    // ─── Hash Tracking ─────────────────────────────────────────

    private loadState(): Record<string, string> {
        const sp = statePath(this.projectRoot);
        if (!fs.existsSync(sp)) return {};
        try {
            return JSON.parse(fs.readFileSync(sp, 'utf-8'));
        } catch {
            return {};
        }
    }

    private saveState(hashes: Record<string, string>): void {
        fs.writeFileSync(
            statePath(this.projectRoot),
            JSON.stringify(hashes, null, 2),
            'utf-8',
        );
    }

    private findChangedFiles(filePaths: string[]): string[] {
        const hashes = this.loadState();
        const changed: string[] = [];

        for (const relPath of filePaths) {
            const absPath = path.join(this.projectRoot, relPath.replace(/^\//, ''));
            if (!fs.existsSync(absPath)) continue;

            const fhash = fileHash(absPath);
            if (hashes[relPath] !== fhash) {
                changed.push(relPath);
            }
        }

        return changed;
    }

    private markProcessed(relPath: string): void {
        const hashes = this.loadState();
        const absPath = path.join(this.projectRoot, relPath.replace(/^\//, ''));
        hashes[relPath] = fileHash(absPath);
        this.saveState(hashes);
    }

    private unmarkProcessed(relPath: string): void {
        const hashes = this.loadState();
        delete hashes[relPath];
        this.saveState(hashes);
    }

    // ─── Operations Application ───────────────────────────────

    private applyOperations(operations: WikiOperation[]): { created: number; updated: number; createdPages: string[]; updatedPages: string[] } {
        const wRoot = wikiPath(this.projectRoot);
        let created = 0;
        let updated = 0;
        const createdPages: string[] = [];
        const updatedPages: string[] = [];

        for (const op of operations) {
            const action = op.action;

            // create / update / upsert
            if (action === 'create' || action === 'update' || action === 'upsert') {
                const relPath = op.path;
                const content = op.content;
                if (!relPath || !content) {
                    console.warn(`[wiki] Skipping invalid operation: ${JSON.stringify(op)}`);
                    continue;
                }

                const dest = path.join(wRoot, relPath);
                const destDir = path.dirname(dest);
                fs.mkdirSync(destDir, { recursive: true });

                const exists = fs.existsSync(dest);
                fs.writeFileSync(dest, content, 'utf-8');

                if (exists) {
                    updated++;
                    updatedPages.push(relPath);
                } else {
                    created++;
                    createdPages.push(relPath);
                }
            }

            // update_index
            else if (action === 'update_index') {
                const newEntries = op.new_entries || [];
                const logEntry = op.log_entry || '';

                if (newEntries.length > 0) {
                    const indexFile = path.join(wRoot, 'index.md');
                    let current = fs.existsSync(indexFile)
                        ? fs.readFileSync(indexFile, 'utf-8')
                        : '# Wiki Index\n\n> Auto-maintained by Wiki, do not modify manually\n\n## Entities\n\n## Concepts\n\n## Synthesis\n';

                    // Section headers mapped by wiki path prefix
                    const sectionMap: Record<string, string> = {
                        'entities': '## Entities',
                        'concepts': '## Concepts',
                        'synthesis': '## Synthesis',
                    };

                    for (const entry of newEntries) {
                        const trimmed = entry.trim();
                        if (!trimmed) continue;
                        if (current.includes(trimmed)) continue;

                        // Parse [[page name]] from entry to determine section
                        // Format: [[page name]] — description or [[page name|alias]] — description
                        const linkMatch = trimmed.match(/\[\[([^\]]+)\]\]/);
                        let sectionHeader = '';
                        if (linkMatch) {
                            const pageName = linkMatch[1]; // e.g. "AuthService" or "AuthService|Auth Service"
                            const actualName = pageName.includes('|') ? pageName.split('|')[0] : pageName;
                            // Find the subdirectory where the file actually exists
                            const wRoot = wikiPath(this.projectRoot);
                            for (const [dir, header] of Object.entries(sectionMap)) {
                                const candidate = path.join(wRoot, dir, `${actualName}.md`);
                                if (fs.existsSync(candidate)) {
                                    sectionHeader = header;
                                    break;
                                }
                                // If not found, try fuzzy search
                                const dirPath = path.join(wRoot, dir);
                                if (fs.existsSync(dirPath)) {
                                    const files = fs.readdirSync(dirPath);
                                    const found = files.some(f => f.replace(/\.md$/, '').toLowerCase() === actualName.toLowerCase());
                                    if (found) {
                                        sectionHeader = header;
                                        break;
                                    }
                                }
                            }
                        }

                        if (sectionHeader) {
                            // Insert entry at the end of the corresponding section
                            const lines = current.split('\n');
                            let secStart = -1;
                            let secEnd = lines.length;

                            for (let i = 0; i < lines.length; i++) {
                                if (lines[i].trim() === sectionHeader) {
                                    secStart = i;
                                } else if (secStart !== -1 && lines[i].startsWith('## ') && i > secStart) {
                                    secEnd = i;
                                    break;
                                }
                            }

                            if (secStart !== -1) {
                                // Insert entry at secEnd (i.e., before the next section header)
                                lines.splice(secEnd, 0, trimmed);
                                current = lines.join('\n');
                            } else {
                                // Section header not found, append to end
                                current += `\n${trimmed}`;
                            }
                        } else {
                            // Cannot determine section, append to end
                            current += `\n${trimmed}`;
                        }
                    }

                    fs.writeFileSync(indexFile, current, 'utf-8');
                }

                if (logEntry) {
                    const logFile = path.join(wRoot, 'log.md');
                    let logCurrent = fs.existsSync(logFile)
                        ? fs.readFileSync(logFile, 'utf-8')
                        : '# Wiki Operation Log\n\n| Date | Operation | Source | Description |\n|------|-----------|--------|-------------|\n';
                    logCurrent += `| ${logEntry} |\n`;
                    fs.writeFileSync(logFile, logCurrent, 'utf-8');
                }
            }
        }

        return { created, updated, createdPages, updatedPages };
    }
}

// ═══════════════════════════════════════════════════════════════
//  Utility Functions
// ═══════════════════════════════════════════════════════════════

/**
 * Escapes special regex characters in a string for safe use in RegExp constructor.
 */
function escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Computes the MD5 hash of a file.
 */
function fileHash(filePath: string): string {
    try {
        const buffer = fs.readFileSync(filePath);
        return crypto.createHash('md5').update(buffer as any).digest('hex');
    } catch {
        return '';
    }
}

/**
 * Checks whether the JSON returned by the LLM is complete (not truncated).
 * Simple strategy: extract the `{...}` portion and check that braces are balanced
 * and the final Object/Array is properly closed.
 */
function isJsonComplete(text: string): boolean {
    // Find the first { and last }
    const first = text.indexOf('{');
    const last = text.lastIndexOf('}');
    if (first === -1 || last === -1 || last <= first) return false;

    const jsonPart = text.slice(first, last + 1);
    let depth = 0;
    let inString = false;
    let escaped = false;

    for (const ch of jsonPart) {
        if (escaped) {
            escaped = false;
            continue;
        }
        if (ch === '\\' && inString) {
            escaped = true;
            continue;
        }
        if (ch === '"') {
            inString = !inString;
            continue;
        }
        if (inString) continue;
        if (ch === '{' || ch === '[') depth++;
        if (ch === '}' || ch === ']') depth--;
        if (depth < 0) return false;
    }

    // depth must return to zero, and the original text must end with } (or only whitespace after })
    if (depth !== 0) return false;
    const afterLastBrace = text.slice(last + 1).trim();
    return afterLastBrace.length === 0;
}

/**
 * Splits text into chunks by paragraph, trying not to cut paragraphs in half.
 */
function splitChunks(text: string, size: number): string[] {
    if (text.length <= size) return [text];

    const chunks: string[] = [];
    const paragraphs = text.split('\n\n');
    let current = '';

    for (const para of paragraphs) {
        if (current.length + para.length > size && current) {
            chunks.push(current);
            current = para;
        } else {
            current += (current ? '\n\n' : '') + para;
        }
    }

    if (current) {
        chunks.push(current);
    }

    return chunks;
}

// ─── Wiki Search Helpers ──────────────────────────────────────

interface WikiIndexPage {
    path: string;
    title: string;
    confidence?: string;
    pageType?: string;
    content: string;
}

interface WikiIndex {
    pages: WikiIndexPage[];
    idf: Record<string, number>;
    tfDocs: Record<string, number>[];
    avgDl: number;
}

/**
 * Loads the Wiki search index (wiki/wiki_index.json).
 */
function loadWikiIndex(wRoot: string): WikiIndex | null {
    const indexPath = path.join(wRoot, 'wiki_index.json');
    if (!fs.existsSync(indexPath)) return null;
    try {
        return JSON.parse(fs.readFileSync(indexPath, 'utf-8'));
    } catch {
        return null;
    }
}

/**
 * Tokenizes text (mixed Chinese/English).
 */
function tokenize(text: string): string[] {
    const t: string[] = [];
    const lower = text.toLowerCase();
    t.push(...(lower.match(/[a-z][a-z0-9]*/g) || []));
    const camel = text.match(/[A-Z][a-z0-9]+/g) || [];
    t.push(...camel.map(w => w.toLowerCase()));
    const zh = text.match(/[\u4e00-\u9fff]/g) || [];
    t.push(...zh);
    for (let i = 0; i < zh.length - 1; i++) t.push(zh[i] + zh[i + 1]);
    for (let i = 0; i < zh.length - 2; i++) t.push(zh[i] + zh[i + 1] + zh[i + 2]);
    // Extract [[page name]] format wiki links as index terms
    t.push(...(text.match(/\[\[([^\]]+)\]\]/g) || []).map(l => {
        const inner = l.slice(2, -2); // Remove [[ and ]]
        const name = inner.includes('|') ? inner.split('|')[0] : inner; // Take name before alias
        return name.toLowerCase();
    }).filter(Boolean));
    return t;
}

/**
 * Extracts [[page name]] format links from Markdown content.
 * Supports [[page name]] and [[page name|alias]] formats.
 * Returns the page name part (without .md suffix or path).
 */
function extractWikiLinks(content: string): string[] {
    const links: string[] = [];
    for (const m of content.matchAll(/\[\[([^\]]+)\]\]/g)) {
        const link = m[1]; // e.g. "AuthService" or "AuthService|Auth Service"
        // If alias format [[name|display]], take the name part
        const name = link.includes('|') ? link.split('|')[0] : link;
        links.push(name);
    }
    return links;
}