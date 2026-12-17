import fs from 'fs/promises';
import type { BuiltinMCPContext, BuiltinMCPService, CallToolResult } from '../types';
import { EndNoteProjectLink } from '../../models/endnote';
import { getEndNoteItem, searchEndNoteItems } from '../../lib/endnote/library';
import { formatEndNoteItem, formatEndNoteSearchResults } from './formatter';
import { ENDNOTE_TOOLS } from './tools';

const pdfParse = require('pdf-parse');

let instance: BuiltinMCPService | null = null;

async function resolveLibraryPath(ctx?: BuiltinMCPContext): Promise<string> {
    if (ctx?.projectId === undefined || ctx.projectId === null) {
        throw new Error('EndNote MCP requires an active project with a linked library');
    }
    const link = await EndNoteProjectLink.findOne({ where: { project_id: Number(ctx.projectId) } });
    if (!link?.library_path) {
        throw new Error('This project has no linked EndNote library. Add the EndNote source and choose a .enl file.');
    }
    return link.library_path;
}

export function createEndNoteService(): BuiltinMCPService {
    if (instance) return instance;

    instance = {
        id: 'endnote-mcp',
        name: 'EndNote MCP',
        description: 'Search and read metadata/PDF text from a linked local EndNote library',
        tag: 'Research',
        get tools() {
            return ENDNOTE_TOOLS;
        },
        async handleToolCall(name: string, args: any, _env?: Record<string, string>, ctx?: BuiltinMCPContext): Promise<CallToolResult> {
            try {
                const text = await executeTool(name, args, ctx);
                return { content: [{ type: 'text', text }] };
            } catch (error: any) {
                return {
                    content: [{ type: 'text', text: `Error executing tool '${name}': ${error?.message || 'Unknown error'}` }],
                    isError: true,
                };
            }
        },
    };

    return instance;
}

async function executeTool(name: string, args: any, ctx?: BuiltinMCPContext): Promise<string> {
    const libraryPath = await resolveLibraryPath(ctx);

    switch (name) {
        case 'endnote_item_metadata': {
            const recordId: string = args.record_id;
            if (!recordId) throw new Error('Missing required argument: record_id');
            const detail = await getEndNoteItem(libraryPath, recordId);
            return formatEndNoteItem(detail.item);
        }
        case 'endnote_item_fulltext': {
            const recordId: string = args.record_id;
            if (!recordId) throw new Error('Missing required argument: record_id');
            const detail = await getEndNoteItem(libraryPath, recordId);
            const header = formatEndNoteItem(detail.item);
            const att = detail.attachments[0];
            if (!att) {
                return `${header}\n\n[No PDF attachment found in the EndNote library for this record.]`;
            }
            const buf = await fs.readFile(att.absolutePath);
            let text = '';
            try {
                const parsed = await pdfParse(buf);
                text = parsed?.text || '';
            } catch {
                text = '[PDF present but text extraction failed.]';
            }
            const wordCount = text.split(/\s+/).filter(Boolean).length;
            return `${header}\n\n## PDF text (~${wordCount} words)\n\n${text}`;
        }
        case 'endnote_search_items': {
            const query: string = args.query;
            if (!query) throw new Error('Missing required argument: query');
            const limit = Math.min(50, Math.max(1, Number(args.limit) || 10));
            const { items } = await searchEndNoteItems(libraryPath, { q: query, start: 0, limit });
            return formatEndNoteSearchResults(query, items);
        }
        default:
            throw new Error(`Unknown tool: ${name}`);
    }
}

export default createEndNoteService;