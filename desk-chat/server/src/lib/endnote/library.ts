/**
 * Read-only access to local EndNote libraries (.enl + .Data).
 * Supports SQLite catalog in .enl, enl_refs (legacy), or .Data/sdb/sdb.eni (EndNote 20+).
 */
import fs from 'fs/promises';
import fsSync from 'fs';
import path from 'path';
import os from 'os';
import { randomUUID } from 'crypto';
import sqlite3 from 'sqlite3';

const SQLITE_MAGIC = 'SQLite format 3';

export interface EndNoteRefRow {
    id: number;
    title?: string;
    author?: string;
    year?: string;
    secondary_title?: string;
    abstract?: string;
    keywords?: string;
    electronic_resource_number?: string;
    doi?: string;
    url?: string;
    research_notes?: string;
    reference_type?: number;
}

export interface EndNoteItemSlim {
    id: string;
    title: string;
    creators: string[];
    year: string;
    abstract: string;
    publicationTitle: string;
    doi: string;
    tags: string[];
    hasPdf: boolean;
}

export interface EndNoteAttachmentInfo {
    filePath: string;
    absolutePath: string;
}

function isSqliteFile(filePath: string): boolean {
    try {
        const fd = fsSync.openSync(filePath, 'r');
        const buf = Buffer.alloc(16);
        fsSync.readSync(fd, buf, 0, 16, 0);
        fsSync.closeSync(fd);
        return buf.toString('utf8', 0, 15) === SQLITE_MAGIC;
    } catch {
        return false;
    }
}

/** `/path/MyLibrary.enl` → `/path/MyLibrary.Data` */
export function deriveDataFolder(enlPath: string): string {
    const resolved = path.resolve(enlPath);
    const dir = path.dirname(resolved);
    const base = path.basename(resolved, path.extname(resolved));
    return path.join(dir, `${base}.Data`);
}

/** Resolve the SQLite file that holds the `refs` / `enl_refs` table. */
export function resolveCatalogDbPath(enlPath: string): string {
    const enl = path.resolve(enlPath);
    if (!enl.toLowerCase().endsWith('.enl')) {
        throw new Error('EndNote library path must point to a .enl file');
    }
    const dataSdb = path.join(deriveDataFolder(enl), 'sdb', 'sdb.eni');
    if (fsSync.existsSync(dataSdb) && isSqliteFile(dataSdb)) {
        return dataSdb;
    }
    if (isSqliteFile(enl)) {
        return enl;
    }
    throw new Error(
        'Could not open EndNote catalog. Ensure the .enl file exists and the matching .Data folder is beside it.',
    );
}

async function copyDbSnapshot(dbPath: string): Promise<{ dbFile: string; tempDir: string }> {
    const tempDir = path.join(os.tmpdir(), `sally-endnote-${randomUUID()}`);
    await fs.mkdir(tempDir, { recursive: true });
    const dbFile = path.join(tempDir, path.basename(dbPath));
    await fs.copyFile(dbPath, dbFile);
    for (const suffix of ['-wal', '-shm', '-journal']) {
        try {
            await fs.copyFile(dbPath + suffix, dbFile + suffix);
        } catch {
            /* optional sidecars */
        }
    }
    return { dbFile, tempDir };
}

function openDatabase(filePath: string): Promise<sqlite3.Database> {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(filePath, sqlite3.OPEN_READONLY, (err) => {
            if (err) reject(err);
            else resolve(db);
        });
    });
}

function dbAll<T>(db: sqlite3.Database, sql: string, params: unknown[] = []): Promise<T[]> {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) reject(err);
            else resolve(rows as T[]);
        });
    });
}

function dbGet<T>(db: sqlite3.Database, sql: string, params: unknown[] = []): Promise<T | undefined> {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) reject(err);
            else resolve(row as T | undefined);
        });
    });
}

export interface EndNoteDbSession {
    enlPath: string;
    dataFolder: string;
    catalogPath: string;
    refsTable: string;
    trashFilter: string;
    db: sqlite3.Database;
    close: () => void;
}

async function openEndNoteSession(enlPath: string): Promise<EndNoteDbSession> {
    const catalogPath = resolveCatalogDbPath(enlPath);
    const dataFolder = deriveDataFolder(enlPath);
    let dbFile = catalogPath;
    let tempDir: string | null = null;

    let db: sqlite3.Database;
    try {
        db = await openDatabase(dbFile);
    } catch {
        const snap = await copyDbSnapshot(catalogPath);
        dbFile = snap.dbFile;
        tempDir = snap.tempDir;
        db = await openDatabase(dbFile);
    }

    const tables = await dbAll<{ name: string }>(
        db,
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('refs', 'enl_refs')",
    );
    const names = new Set(tables.map((t) => t.name));
    let refsTable = 'refs';
    if (!names.has('refs') && names.has('enl_refs')) {
        refsTable = 'enl_refs';
    } else if (!names.has('refs')) {
        db.close();
        if (tempDir) await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
        throw new Error('EndNote database has no refs table');
    }

    const colRows = await dbAll<{ name: string }>(db, `PRAGMA table_info(${refsTable})`);
    const cols = new Set(colRows.map((c) => c.name));
    let trashFilter = '1=1';
    if (cols.has('trash_state')) {
        trashFilter = '(trash_state IS NULL OR trash_state = 0)';
    } else if (cols.has('trash')) {
        trashFilter = '(trash IS NULL OR trash = 0)';
    }

    const close = () => {
        db.close();
        if (tempDir) {
            fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
        }
    };

    return { enlPath: path.resolve(enlPath), dataFolder, catalogPath, refsTable, trashFilter, db, close };
}

function splitAuthors(author?: string): string[] {
    if (!author?.trim()) return [];
    return author
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .slice(0, 6);
}

function splitKeywords(keywords?: string): string[] {
    if (!keywords?.trim()) return [];
    return keywords
        .split(/[;\r\n]+/)
        .map((k) => k.trim())
        .filter(Boolean)
        .slice(0, 12);
}

function rowToSlim(row: EndNoteRefRow, hasPdf: boolean): EndNoteItemSlim {
    const doi = (row.doi || row.electronic_resource_number || '').trim();
    return {
        id: String(row.id),
        title: (row.title || '').trim() || '(untitled)',
        creators: splitAuthors(row.author),
        year: (row.year || '').trim().slice(0, 12),
        abstract: (row.abstract || '').trim(),
        publicationTitle: (row.secondary_title || '').trim(),
        doi,
        tags: splitKeywords(row.keywords),
        hasPdf,
    };
}

async function hasFileResTable(db: sqlite3.Database): Promise<boolean> {
    const row = await dbGet<{ name: string }>(
        db,
        "SELECT name FROM sqlite_master WHERE type='table' AND name='file_res'",
    );
    return Boolean(row?.name);
}

export async function resolveEndNotePdf(
    session: EndNoteDbSession,
    refsId: number,
): Promise<EndNoteAttachmentInfo | null> {
    if (!(await hasFileResTable(session.db))) return null;
    const rows = await dbAll<{ file_path: string; file_type?: number }>(
        session.db,
        'SELECT file_path, file_type FROM file_res WHERE refs_id = ? ORDER BY file_type ASC',
        [refsId],
    );
    const pick =
        rows.find((r) => r.file_type === 1 || r.file_type === 4)
        || rows.find((r) => (r.file_path || '').toLowerCase().includes('.pdf'))
        || rows[0];
    if (!pick?.file_path) return null;

    let rel = pick.file_path.replace(/^internal-pdf:\/\//i, '').trim();
    rel = rel.replace(/^\/+/, '');
    const absolutePath = path.join(session.dataFolder, 'PDF', rel);
    if (!fsSync.existsSync(absolutePath)) {
        return null;
    }
    return { filePath: rel, absolutePath };
}

export async function withEndNoteLibrary<T>(
    enlPath: string,
    fn: (session: EndNoteDbSession) => Promise<T>,
): Promise<T> {
    const session = await openEndNoteSession(enlPath);
    try {
        return await fn(session);
    } finally {
        session.close();
    }
}

export async function countEndNoteRefs(enlPath: string): Promise<number> {
    return withEndNoteLibrary(enlPath, async (session) => {
        const row = await dbGet<{ n: number }>(
            session.db,
            `SELECT COUNT(*) AS n FROM ${session.refsTable} WHERE ${session.trashFilter}`,
        );
        return Number(row?.n ?? 0);
    });
}

export async function searchEndNoteItems(
    enlPath: string,
    opts: { q?: string; start?: number; limit?: number },
): Promise<{ items: EndNoteItemSlim[]; total: number }> {
    const q = (opts.q || '').trim();
    const start = Math.max(0, opts.start ?? 0);
    const limit = Math.min(100, Math.max(1, opts.limit ?? 25));

    return withEndNoteLibrary(enlPath, async (session) => {
        const params: unknown[] = [];
        let where = session.trashFilter;
        if (q) {
            where += ' AND (title LIKE ? OR author LIKE ? OR secondary_title LIKE ?)';
            const like = `%${q}%`;
            params.push(like, like, like);
        }

        const totalRow = await dbGet<{ n: number }>(
            session.db,
            `SELECT COUNT(*) AS n FROM ${session.refsTable} WHERE ${where}`,
            params,
        );
        const total = Number(totalRow?.n ?? 0);

        const selectCols = [
            'id', 'title', 'author', 'year', 'secondary_title', 'abstract', 'keywords',
            'electronic_resource_number', 'reference_type',
        ];
        const colRows = await dbAll<{ name: string }>(session.db, `PRAGMA table_info(${session.refsTable})`);
        const available = new Set(colRows.map((c) => c.name));
        if (available.has('doi')) selectCols.push('doi');
        if (available.has('url')) selectCols.push('url');

        const sql = `SELECT ${selectCols.filter((c) => available.has(c)).join(', ')}
            FROM ${session.refsTable} WHERE ${where}
            ORDER BY id DESC LIMIT ? OFFSET ?`;
        const rows = await dbAll<EndNoteRefRow>(session.db, sql, [...params, limit, start]);

        const fileRes = await hasFileResTable(session.db);
        const items: EndNoteItemSlim[] = [];
        for (const row of rows) {
            let hasPdf = false;
            if (fileRes && row.id != null) {
                const pdf = await resolveEndNotePdf(session, Number(row.id));
                hasPdf = Boolean(pdf);
            }
            items.push(rowToSlim(row, hasPdf));
        }
        return { items, total };
    });
}

export async function getEndNoteItem(enlPath: string, recordId: string): Promise<{
    item: EndNoteItemSlim;
    attachments: { id: string; title: string; filename: string; absolutePath: string }[];
    raw: EndNoteRefRow;
}> {
    const id = Number(recordId);
    if (!Number.isFinite(id)) {
        throw new Error('Invalid record id');
    }

    return withEndNoteLibrary(enlPath, async (session) => {
        const row = await dbGet<EndNoteRefRow>(
            session.db,
            `SELECT * FROM ${session.refsTable} WHERE id = ? AND ${session.trashFilter}`,
            [id],
        );
        if (!row) {
            throw new Error('Reference not found');
        }
        const pdf = await resolveEndNotePdf(session, id);
        const attachments: { id: string; title: string; filename: string; absolutePath: string }[] = [];
        if (pdf) {
            const filename = path.basename(pdf.absolutePath);
            attachments.push({
                id: String(id),
                title: (row.title || filename).trim(),
                filename,
                absolutePath: pdf.absolutePath,
            });
        }
        return {
            item: rowToSlim(row, Boolean(pdf)),
            attachments,
            raw: row,
        };
    });
}