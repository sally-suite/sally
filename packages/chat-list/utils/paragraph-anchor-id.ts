/**
 * Stable paragraph anchor ids (paraId) — shared parse/format for read + execute.
 *
 * Read line:  [§5|@920|H1] text
 * Write anchor: @920 | @2a3f8912 | §5 | §5/@920
 */

export type ParsedParagraphAnchor =
    | { kind: 'index'; index: number }
    | { kind: 'stable'; stableId: string }
    | { kind: 'both'; index: number; stableId: string }
    | { kind: 'special'; special: 'start' | 'cursor' | 'invalid' };

const STABLE_LEADER = '@';

/** Doc paragraph stable id write anchor, e.g. @920 */
export function isDocStableParaAnchor(anchor: string): boolean {
    return /^@[\w-]+$/i.test(String(anchor || '').trim());
}

/** Normalize stable id token for map keys (lowercase, no spaces). */
export function normalizeStableIdToken(raw: string): string {
    return String(raw || '').trim().toLowerCase();
}

/** Format id segment inside read prefix: §N|@xxx| */
export function formatStableIdSegment(stableId: string): string {
    const id = String(stableId).trim();
    if (!id) return '';
    return `${STABLE_LEADER}${id}`;
}

/** Build middle part of [§N|@…|STYLE] before style tag */
export function formatParagraphAnchorPrefix(
    displayIndex: number,
    stableId?: string | null,
): string {
    const base = `§${displayIndex}`;
    if (!stableId) return `${base}|`;
    return `${base}|${formatStableIdSegment(stableId)}|`;
}

/**
 * Parse tool/command anchor string into locate strategy.
 */
export function parseParagraphAnchor(anchor: string | undefined | null): ParsedParagraphAnchor {
    if (anchor == null) return { kind: 'special', special: 'cursor' };
    const a = String(anchor).trim();
    if (!a || a === '§c') return { kind: 'special', special: 'cursor' };
    if (a === '§0') return { kind: 'special', special: 'start' };

    const bothMatch = a.match(/^§(\d+)\/@([\w-]+)$/i);
    if (bothMatch) {
        const index = parseInt(bothMatch[1], 10);
        const stableId = normalizeStableIdToken(bothMatch[2]);
        if (!stableId || isNaN(index) || index < 1) return { kind: 'special', special: 'invalid' };
        return { kind: 'both', index, stableId };
    }

    if (a.startsWith(STABLE_LEADER)) {
        const stableId = normalizeStableIdToken(a.slice(1));
        if (!stableId) return { kind: 'special', special: 'invalid' };
        return { kind: 'stable', stableId };
    }

    if (a.startsWith('§')) {
        const n = parseInt(a.replace('§', ''), 10);
        if (isNaN(n) || n < 1) return { kind: 'special', special: 'invalid' };
        return { kind: 'index', index: n };
    }

    return { kind: 'special', special: 'invalid' };
}

export function stableIdFromParsed(parsed: ParsedParagraphAnchor): string | null {
    if (parsed.kind === 'stable') return parsed.stableId;
    if (parsed.kind === 'both') return parsed.stableId;
    return null;
}

/** Lease / scope key — same string as write anchor for stable ids */
export function paragraphAnchorLeaseKey(anchor: string): string | null {
    const parsed = parseParagraphAnchor(anchor);
    const sid = stableIdFromParsed(parsed);
    if (sid) return `${STABLE_LEADER}${sid}`;
    if (parsed.kind === 'index') return `§${parsed.index}`;
    return null;
}

/** Parse stable id from read line inner prefix e.g. "§5|@920|" */
export function parseStableIdFromReadPrefix(inner: string): { displayIndex?: number; stableId?: string } {
    const m = inner.match(/^§(\d+)\|(?:@([\w-]+)\|)?/i);
    if (!m) return {};
    const displayIndex = parseInt(m[1], 10);
    const stableId = m[2] ? normalizeStableIdToken(m[2]) : undefined;
    return {
        displayIndex: isNaN(displayIndex) ? undefined : displayIndex,
        stableId,
    };
}

export function readLineMatchesAnchor(lineAnchor: string, queryAnchor: string): boolean {
    const q = String(queryAnchor).trim();
    if (!q) return false;
    const parsed = parseParagraphAnchor(q);
    if (parsed.kind === 'stable' || parsed.kind === 'both') {
        const sid = stableIdFromParsed(parsed)!;
        const lineInner = lineAnchor.replace(/^§/, '');
        const fromLine = parseStableIdFromReadPrefix(`§${lineInner}`);
        if (fromLine.stableId && fromLine.stableId === sid) return true;
        return false;
    }
    if (parsed.kind === 'index') {
        const norm = q.startsWith('§') ? q : `§${parsed.index}`;
        return lineAnchor === norm || lineAnchor === String(parsed.index);
    }
    return lineAnchor === q;
}

const PARA_ID_ATTRS = ['w14:paraId', 'paraId'];

export function extractParaIdFromWpElement(node: Element): string | null {
    if (!node) return null;
    const local = node.localName || node.nodeName?.replace(/^w:/, '');
    if (local !== 'p') return null;
    for (const name of PARA_ID_ATTRS) {
        const v = node.getAttribute?.(name) ?? (node as any).getAttributeNS?.('', name);
        if (v) return String(v).trim().toUpperCase();
    }
    if (node.attributes) {
        for (let i = 0; i < node.attributes.length; i++) {
            const attr = node.attributes[i];
            if (attr.name === 'paraId' || attr.name.endsWith(':paraId')) {
                const v = attr.value?.trim();
                if (v) return v.toUpperCase();
            }
        }
    }
    return null;
}

export function formatWriteAnchorFromStableId(stableId: string): string {
    return `${STABLE_LEADER}${normalizeStableIdToken(stableId)}`;
}

export function extractTopLevelParagraphIdsFromBodyOoxml(ooxml: string): (string | null)[] {
    if (!ooxml || typeof DOMParser === 'undefined') return [];
    const parser = new DOMParser();
    const doc = parser.parseFromString(ooxml, 'text/xml');
    const body = doc.getElementsByTagName('w:body')[0];
    if (!body) return [];

    const ids: (string | null)[] = [];

    const walk = (parent: Element) => {
        for (let i = 0; i < parent.childNodes.length; i++) {
            const node = parent.childNodes[i] as Element;
            if (!node || node.nodeType !== 1) continue;
            const name = node.nodeName;
            if (name === 'w:p') {
                ids.push(extractParaIdFromWpElement(node));
            } else if (name === 'w:tbl') {
                continue;
            } else if (name === 'w:sdt') {
                const contents = node.getElementsByTagName('w:sdtContent');
                if (contents.length > 0) walk(contents[0]);
            } else if (name === 'w:ins' || name === 'w:moveTo' || name === 'w:customXml') {
                walk(node);
            }
        }
    };

    walk(body);
    return ids;
}

export function buildStableIdToDisplayIndex(ids: (string | null)[]): Map<string, number> {
    const map = new Map<string, number>();
    ids.forEach((id, i) => {
        if (!id) return;
        map.set(normalizeStableIdToken(id), i + 1);
    });
    return map;
}
