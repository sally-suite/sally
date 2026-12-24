/**
 * OoxmlDocumentReader
 *
 * High-level document reader for OOXML, following the same pattern as OoxmlReader.
 * Uses nodePath (e.g. "w:body/w:p[3]") as anchors — the OOXML equivalent of §N.
 *
 * Usage:
 *   const handle = parseOoxml(xml);
 *   const reader = new OoxmlDocumentReader();
 *   const map = reader.getMap(handle, { keywords: ['important'] });
 *   const chunk = reader.read(handle, { aroundKeyword: 'important', contextParagraphs: 10 });
 */

import type { OoxmlHandle } from './types';
import { queryOoxml } from './query';
import { extractText } from './text';
import { resolveNodeByPath } from './utils/path-builder';

// ── style-map helpers ───────────────────────────────────────────

/** Build styleId → styleName map from the Flat OPC styles.xml part via XPath. */
function buildStyleMap(handle: OoxmlHandle): Record<string, string> {
  // All w:style nodes in the package (styles.xml part)
  const styles = queryOoxml(handle, '//w:style');
  console.log('style')
  console.log(styles)
  const pathToId = new Map<string, string>();
  for (const s of styles) {
    const id = s.attrs['w:styleId'];
    if (id) pathToId.set(s.nodePath, id);
  }

  // All w:name nodes — derive parent w:style path
  const names = queryOoxml(handle, '//w:style/w:name');
  const pathToName = new Map<string, string>();
  for (const n of names) {
    const val = n.attrs['w:val'];
    if (!val) continue;
    // "w:body/.../w:style[3]/w:name[1]" → "w:body/.../w:style[3]"
    const stylePath = n.nodePath.replace(/\/w:name\[\d+\]$/, '');
    pathToName.set(stylePath, val);
  }

  const map: Record<string, string> = {};
  for (const [stylePath, id] of pathToId) {
    const name = pathToName.get(stylePath);
    if (name) map[id] = name;
  }
  console.log(map)
  return map;
}

/**
 * Resolve a w:pStyle/@w:val to a heading level.
 * Uses styleMap to translate style IDs to names first (e.g. "1" → "Heading 1").
 * Returns { level, styleName } or null if the style is not a heading.
 */
function resolveStyleAsHeading(
  styleVal: string,
  styleMap: Record<string, string>
): { level: number; styleName: string } | null {
  const name = styleMap[styleVal] || styleVal;
  return classifyHeading(name);
}

/** Check whether a style name represents a heading and return its level. */
function classifyHeading(name: string): { level: number; styleName: string } | null {
  if (!name) return null;

  // "Heading 1" ~ "Heading 9"
  let m = name.match(/^heading\s*([1-9])$/i);
  if (m) return { level: parseInt(m[1], 10), styleName: name };

  // 中文 "标题1" ~ "标题9"
  m = name.match(/^标题\s*([1-9])$/);
  if (m) return { level: parseInt(m[1], 10), styleName: name };

  // Plain number "1"~"9" (common alias when styles.xml is missing)
  m = name.match(/^([1-9])$/);
  if (m) return { level: parseInt(m[1], 10), styleName: name };

  // Title / Subtitle
  if (/^title$/i.test(name) || /^标题$/.test(name)) return { level: 0, styleName: name };
  if (/^subtitle$/i.test(name) || /^副标题$/.test(name)) return { level: 0.5, styleName: name };

  return null;
}

// ── types ──────────────────────────────────────────────────────

export interface IOoxmlDocMapOptions {
    /** Sampling interval for preview samples (every N paragraphs) */
    sampleInterval?: number;
    /** Keywords to locate in the document */
    keywords?: string[];
}

export interface IOoxmlHeading {
    nodePath: string;
    /** 0=Title, 0.5=Subtitle, 1-6=Heading1-6 */
    level: number;
    text: string;
    /** 1-based paragraph index */
    index: number;
}

export interface IOoxmlParagraph {
    /** 1-based index in document order */
    index: number;
    nodePath: string;
    /** First 400 chars of paragraph text */
    text: string;
    /** w:pStyle/@w:val — the raw style ID (e.g. "1", "Heading1", "Title"). Use with setAttribute to change paragraph style. */
    styleId: string | null;
    /** Resolved heading style name (e.g. "Heading 1", "heading 1"), or null if not a heading */
    styleName: string | null;
    /** Whether this paragraph contains OMath (formula) */
    hasMath: boolean;
    /** Whether this is a list item (has numPr) */
    isList: boolean;
}

export interface IOoxmlTable {
    nodePath: string;
    /** 1-based paragraph index of the table */
    index: number;
}

export interface IOoxmlImage {
    nodePath: string;
    /** 1-based paragraph index where the image is anchored */
    index: number;
}

export interface IOoxmlDocMap {
    stats: {
        totalParagraphs: number;
        totalChars: number;
        estimatedTokens: number;
    };
    headings: IOoxmlHeading[];
    paragraphs: IOoxmlParagraph[];
    tables: IOoxmlTable[];
    images: IOoxmlImage[];
    /** Interval samples with nodePath as anchor */
    samples: Array<{ nodePath: string; preview: string }>;
    /** Keyword → locations */
    keywordLocations: Record<string, Array<{ nodePath: string; context: string; suggestedRange: [string, string] }>>;
    /** Full plain text of the document */
    plainText: string;
    usageHint: string;
}

export interface IOoxmlReadOptions {
    /** Start reading from this nodePath (paragraph-level anchor) */
    startNodePath?: string | null;
    /** Stop reading at this nodePath (inclusive) */
    endNodePath?: string | null;
    /** Jump to content around this keyword */
    aroundKeyword?: string | null;
    /** Number of paragraphs of context on each side when using aroundKeyword */
    contextParagraphs?: number;
    /** Include metadata in the response */
    returnMetadata?: boolean;
}

export interface IOoxmlReadMetadata {
    totalParagraphs: number;
    totalChars: number;
    /** [startNodePath, endNodePath] of the viewed range */
    viewedRange: [string, string];
    isPartial: boolean;
    estimatedTokens: number;
    /** Suggested next range if more content follows */
    nextRangeSuggestion?: [string, string];
    locatedByKeyword?: string;
}

export interface IOoxmlReadResponse {
    success: boolean;
    /** Anchor-format text content: "[nodePath] text..." */
    content?: string;
    metadata?: IOoxmlReadMetadata;
    /** Paragraph objects in the viewed range (for structured consumption) */
    paragraphs?: IOoxmlParagraph[];
    error?: string;
    suggestion?: string;
}

// ── OoxmlDocumentReader ────────────────────────────────────────

export class OoxmlDocumentReader {

    // ── helpers ────────────────────────────────────────────────

    /**
     * Build a lookup: nodePath → index in the all-paragraphs array.
     */
    private buildPathIndex(paragraphs: IOoxmlParagraph[]): Map<string, number> {
        const map = new Map<string, number>();
        for (const p of paragraphs) {
            map.set(p.nodePath, p.index - 1); // convert to 0-based
        }
        return map;
    }

    /**
     * Find the paragraph index (0-based) that best matches a given nodePath.
     * Handles both exact paragraph paths and child paths (e.g., w:body/w:p[3]/w:r[1]).
     */
    private findParagraphIndex(
        nodePath: string,
        paragraphs: IOoxmlParagraph[],
        pathIndex: Map<string, number>
    ): number {
        // Exact match
        const exact = pathIndex.get(nodePath);
        if (exact !== undefined) return exact;

        // Try prefix match: the given nodePath might be a child of a paragraph
        // e.g. "w:body/w:p[3]/w:r[1]" → find "w:body/w:p[3]"
        for (const p of paragraphs) {
            if (nodePath.startsWith(p.nodePath + '/') || nodePath.startsWith(p.nodePath + '[')) {
                return p.index - 1;
            }
        }

        return -1;
    }

    /**
     * Find the first paragraph containing the keyword (case-insensitive).
     */
    private findKeywordParagraph(
        keyword: string,
        paragraphs: IOoxmlParagraph[]
    ): number {
        const kw = keyword.toLowerCase();
        for (let i = 0; i < paragraphs.length; i++) {
            if (paragraphs[i].text.toLowerCase().includes(kw)) {
                return i;
            }
        }
        return -1;
    }

    // ── getMap ─────────────────────────────────────────────────

    /**
     * Return a full document structure overview: headings, paragraphs with nodePaths,
     * tables, images, keyword locations, and sampled previews.
     *
     * Designed to be called first so an LLM can understand the document
     * before making targeted read() calls.
     */
    getMap(handle: OoxmlHandle, options: IOoxmlDocMapOptions = {}): IOoxmlDocMap {
        const { sampleInterval = 20, keywords = [] } = options;

        // -- all paragraphs --
        const allP = queryOoxml(handle, '//w:p');
        // -- heading detection via styleMap --
        // Build styleId → styleName map from /word/styles.xml in Flat OPC.
        const styleMap = buildStyleMap(handle);

        // Build paragraph-path → w:pStyle/@w:val map.
        // Query //w:p/w:pPr/w:pStyle, then derive the parent paragraph path.
        const pStyles = queryOoxml(handle, '//w:p/w:pPr/w:pStyle');
        const paraPathToStyleVal = new Map<string, string>();
        for (const ps of pStyles) {
            const val = ps.attrs['w:val'];
            if (!val) continue;
            // nodePath: "w:body/w:p[3]/w:pPr[1]/w:pStyle[1]" → "w:body/w:p[3]"
            const paraPath = ps.nodePath.replace(/\/w:pPr\[\d+\]\/w:pStyle\[\d+\]$/, '');
            if (paraPath) paraPathToStyleVal.set(paraPath, val);
        }

        const headingPathToLevel = new Map<string, { level: number; style: string }>();
        for (const [paraPath, styleVal] of paraPathToStyleVal) {
            const resolved = resolveStyleAsHeading(styleVal, styleMap);
            if (resolved) {
                headingPathToLevel.set(paraPath, { level: resolved.level, style: resolved.styleName });
            }
        }
        console.log(headingPathToLevel)
        // Also check outlineLvl for paragraphs that don't have a heading style
        for (const p of allP) {
            if (headingPathToLevel.has(p.nodePath)) continue;
            const pNode = resolveNodeByPath(handle, p.nodePath) as Element | null;
            if (!pNode) continue;
            const outlineLvlNodes = pNode.getElementsByTagName('w:outlineLvl');
            if (outlineLvlNodes.length > 0) {
                const val = outlineLvlNodes[0].getAttribute('w:val');
                if (val !== null) {
                    const lvl = parseInt(val, 10);
                    if (!isNaN(lvl) && lvl >= 0 && lvl <= 8) {
                        headingPathToLevel.set(p.nodePath, { level: lvl + 1, style: `OutlineLvl ${lvl + 1}` });
                    }
                }
            }
        }
        console.log(headingPathToLevel)


        // -- list detection (paragraphs with numPr) --
        const listPaths = new Set<string>();
        const listPs = queryOoxml(handle, '//w:p[w:pPr/w:numPr]');
        for (const lp of listPs) {
            listPaths.add(lp.nodePath);
        }

        // -- math detection (pre-query all math elements and match by paragraph index) --
        const mathParagraphIndices = new Set<number>();
        const allMathElements = [
            ...queryOoxml(handle, '//m:oMath'),
            ...queryOoxml(handle, '//m:oMathPara'),
        ];
        for (const m of allMathElements) {
            const match = m.nodePath.match(/w:p\[(\d+)\]/);
            if (match) {
                mathParagraphIndices.add(parseInt(match[1], 10));
            }
        }

        // -- build paragraph array --
        const paragraphs: IOoxmlParagraph[] = [];
        const headings: IOoxmlHeading[] = [];

        for (let i = 0; i < allP.length; i++) {
            const p = allP[i];
            const headingInfo = headingPathToLevel.get(p.nodePath);

            // Check for math by paragraph index
            const hasMath = mathParagraphIndices.has(i + 1);

            const para: IOoxmlParagraph = {
                index: i + 1,
                nodePath: p.nodePath,
                text: p.textContent.substring(0, 400),
                styleId: paraPathToStyleVal.get(p.nodePath) || null,
                styleName: headingInfo?.style || null,
                hasMath,
                isList: listPaths.has(p.nodePath),
            };
            paragraphs.push(para);

            if (headingInfo) {
                headings.push({
                    nodePath: p.nodePath,
                    level: headingInfo.level,
                    text: p.textContent.substring(0, 100),
                    index: i + 1,
                });
            }
        }

        // -- tables --
        const tbls = queryOoxml(handle, '//w:tbl');
        const tables: IOoxmlTable[] = tbls.map(t => ({
            nodePath: t.nodePath,
            index: this.findParagraphIndex(t.nodePath, paragraphs, this.buildPathIndex(paragraphs)) + 1,
        }));

        // -- images (drawings) --
        const drawings = queryOoxml(handle, '//w:drawing');
        const images: IOoxmlImage[] = drawings.map(d => ({
            nodePath: d.nodePath,
            index: this.findParagraphIndex(d.nodePath, paragraphs, this.buildPathIndex(paragraphs)) + 1,
        }));

        // -- interval samples --
        const samples: Array<{ nodePath: string; preview: string }> = [];
        for (let i = 0; i < paragraphs.length; i += sampleInterval) {
            const p = paragraphs[i];
            if (p.text) {
                samples.push({ nodePath: p.nodePath, preview: p.text.substring(0, 100) });
            }
        }

        // -- keyword locations --
        const keywordLocations: Record<string, Array<{ nodePath: string; context: string; suggestedRange: [string, string] }>> = {};
        for (const kw of keywords) {
            const locs: Array<{ nodePath: string; context: string; suggestedRange: [string, string] }> = [];
            const kwLower = kw.toLowerCase();
            for (let i = 0; i < paragraphs.length; i++) {
                if (!paragraphs[i].text.toLowerCase().includes(kwLower)) continue;
                const startIdx = Math.max(0, i - 5);
                const endIdx = Math.min(paragraphs.length - 1, i + 50);
                locs.push({
                    nodePath: paragraphs[i].nodePath,
                    context: paragraphs[i].text.substring(0, 100),
                    suggestedRange: [
                        paragraphs[startIdx].nodePath,
                        paragraphs[endIdx].nodePath,
                    ],
                });
                if (locs.length >= 5) break;
            }
            if (locs.length > 0) keywordLocations[kw] = locs;
        }

        // -- plain text --
        const { plainText } = extractText(handle);

        return {
            stats: {
                totalParagraphs: paragraphs.length,
                totalChars: plainText.length,
                estimatedTokens: Math.ceil(plainText.length / 4),
            },
            headings,
            paragraphs,
            tables,
            images,
            samples,
            keywordLocations,
            plainText,
            usageHint: [
                'Use read({ startNodePath, endNodePath }) to read a specific range.',
                'Use read({ aroundKeyword }) to jump to content by keyword.',
                'Use insert_ooxml with target_path=nodePath to insert content at an anchor.',
                'Use find_replace_text to replace text in the document.',
            ].join(' '),
        };
    }

    // ── read ───────────────────────────────────────────────────

    /**
     * Read a portion of the document, identified by nodePath range or keyword.
     *
     * Returns content in anchor-format (like OoxmlReader):
     *   [w:body/w:p[3]] Paragraph text here...
     *   [w:body/w:p[4]] Another paragraph...
     *
     * The returned nodePaths serve as anchors that can be used directly
     * with insert_ooxml (target_path) or edit-ooxml operations.
     */
    read(handle: OoxmlHandle, options: IOoxmlReadOptions = {}): IOoxmlReadResponse {
        const {
            startNodePath = null,
            endNodePath = null,
            aroundKeyword = null,
            contextParagraphs = 50,
            returnMetadata = false,
        } = options;

        // Build paragraph list (same as getMap but lighter)
        const allP = queryOoxml(handle, '//w:p');

        // Resolve headings via styleMap
        const styleMap = buildStyleMap(handle);
        const pStyles = queryOoxml(handle, '//w:p/w:pPr/w:pStyle');
        const paraPathToStyleVal = new Map<string, string>();
        for (const ps of pStyles) {
            const val = ps.attrs['w:val'];
            if (!val) continue;
            const paraPath = ps.nodePath.replace(/\/w:pPr\[\d+\]\/w:pStyle\[\d+\]$/, '');
            if (paraPath) paraPathToStyleVal.set(paraPath, val);
        }
        const headingPathToStyle = new Map<string, string>();
        for (const [paraPath, styleVal] of paraPathToStyleVal) {
            const resolved = resolveStyleAsHeading(styleVal, styleMap);
            if (resolved) {
                headingPathToStyle.set(paraPath, resolved.styleName);
            }
        }

        // -- math detection --
        const mathParagraphIndices = new Set<number>();
        const allMathElements = [
            ...queryOoxml(handle, '//m:oMath'),
            ...queryOoxml(handle, '//m:oMathPara'),
        ];
        for (const m of allMathElements) {
            const match = m.nodePath.match(/w:p\[(\d+)\]/);
            if (match) {
                mathParagraphIndices.add(parseInt(match[1], 10));
            }
        }

        // -- list detection --
        const listPaths = new Set<string>();
        const listPs = queryOoxml(handle, '//w:p[w:pPr/w:numPr]');
        for (const lp of listPs) {
            listPaths.add(lp.nodePath);
        }

        const paragraphs: IOoxmlParagraph[] = allP.map((p, i) => ({
            index: i + 1,
            nodePath: p.nodePath,
            text: p.textContent,
            styleId: paraPathToStyleVal.get(p.nodePath) || null,
            styleName: headingPathToStyle.get(p.nodePath) || null,
            hasMath: mathParagraphIndices.has(i + 1),
            isList: listPaths.has(p.nodePath),
        }));

        const pathIndex = this.buildPathIndex(paragraphs);
        const totalParagraphs = paragraphs.length;
        const { plainText } = extractText(handle);

        let startIdx = 0;
        let endIdx = totalParagraphs - 1;
        let isPartial = false;

        // -- resolve range --
        if (aroundKeyword && !startNodePath && !endNodePath) {
            const kwIdx = this.findKeywordParagraph(aroundKeyword, paragraphs);
            if (kwIdx === -1) {
                return {
                    success: false,
                    error: `Keyword "${aroundKeyword}" not found`,
                    suggestion: 'Use getMap() to browse document structure and find the correct keyword.',
                };
            }
            startIdx = Math.max(0, kwIdx - contextParagraphs);
            endIdx = Math.min(totalParagraphs - 1, kwIdx + contextParagraphs);
            isPartial = true;
        } else if (startNodePath || endNodePath) {
            isPartial = true;
            if (startNodePath) {
                const idx = this.findParagraphIndex(startNodePath, paragraphs, pathIndex);
                if (idx !== -1) startIdx = idx;
            }
            if (endNodePath) {
                const idx = this.findParagraphIndex(endNodePath, paragraphs, pathIndex);
                if (idx !== -1) endIdx = idx;
            }
            if (startIdx > endIdx) {
                endIdx = totalParagraphs - 1;
            }
        }

        // -- build anchor-format content --
        const viewedParagraphs = paragraphs.slice(startIdx, endIdx + 1);
        const contentLines = viewedParagraphs.map(p => {
            const headingMarker = p.styleName ? `|${p.styleName}` : '';
            return `[${p.nodePath}${headingMarker}] ${p.text}`;
        });
        const content = contentLines.join('\n');

        const response: IOoxmlReadResponse = {
            success: true,
            content,
            paragraphs: viewedParagraphs,
        };

        // -- metadata --
        if (returnMetadata || isPartial || aroundKeyword) {
            const meta: IOoxmlReadMetadata = {
                totalParagraphs,
                totalChars: plainText.length,
                viewedRange: [
                    paragraphs[startIdx]?.nodePath || '',
                    paragraphs[endIdx]?.nodePath || '',
                ],
                isPartial,
                estimatedTokens: Math.ceil(content.length / 4),
            };

            if (aroundKeyword) {
                meta.locatedByKeyword = aroundKeyword;
            }

            if (endIdx < totalParagraphs - 1) {
                const nextStart = endIdx + 1;
                const nextEnd = Math.min(nextStart + 1000, totalParagraphs - 1);
                meta.nextRangeSuggestion = [
                    paragraphs[nextStart]?.nodePath || '',
                    paragraphs[nextEnd]?.nodePath || '',
                ];
            }

            response.metadata = meta;
        }

        return response;
    }
}

// ── singleton export ───────────────────────────────────────────

const reader = new OoxmlDocumentReader();

export const getOoxmlMap = (handle: OoxmlHandle, options?: IOoxmlDocMapOptions) =>
    reader.getMap(handle, options);

export const readOoxml = (handle: OoxmlHandle, options?: IOoxmlReadOptions) =>
    reader.read(handle, options);

export default OoxmlDocumentReader;
