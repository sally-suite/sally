import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import { randomUUID } from 'crypto';
import ModelSources, { ModelSourcesModel } from '../models/model_sources';

/**
 * Source Registry: every LLM provider endpoint the desk app can use is a
 * "source". Built-in sources live outside the database:
 *   - 'local'  — this desk server's own user_providers / user_models config
 *   - 'sally'  — the sally.bot online proxy (~/.Sally/token)
 * Enterprise servers are rows in the model_sources table, one per connected
 * server, with ids of the form 'ent:<uuid>'.
 * @module service/sources
 */

const LEGACY_SESSION_FILE = path.join(os.homedir(), '.Sally', 'enterprise-session.json');

export type SourceStatus = 'active' | 'inactive' | 'error';

export interface ModelSourceInfo {
    id: string;
    kind: 'local' | 'sally' | 'enterprise';
    label: string;
    baseUrl: string;
    email: string;
    status: SourceStatus;
    savedAt?: number;
}

/** Enterprise row including the credential (server-side only, never sent to the frontend). */
export interface EnterpriseSource extends ModelSourceInfo {
    kind: 'enterprise';
    credential: string;
}

/** What the LLM Router needs to execute against a source. */
export interface ResolvedSource {
    id: string;
    kind: 'local' | 'sally' | 'enterprise';
    label: string;
    baseUrl: string;
    credential: string;
    email: string;
}

export const LOCAL_SOURCE_ID = 'local';
export const SALLY_SOURCE_ID = 'sally';

// ---------------------------------------------------------------------------
// Legacy single-session migration (~/.Sally/enterprise-session.json → row)
// ---------------------------------------------------------------------------

let legacyMigrated = false;

interface LegacySession {
    url: string;
    token: string;
    email: string;
    savedAt: number;
}

async function migrateLegacyEnterpriseSession(): Promise<void> {
    if (legacyMigrated) return;
    legacyMigrated = true;
    let session: LegacySession | null = null;
    try {
        const raw = await fs.readFile(LEGACY_SESSION_FILE, 'utf-8');
        session = JSON.parse(raw) as LegacySession;
    } catch {
        return;
    }
    if (!session?.url || !session?.token) return;
    try {
        const existing = await ModelSources.findOne({
            where: { baseUrl: session.url, email: session.email || '' },
        });
        if (!existing) {
            await ModelSources.create({
                id: `ent:${randomUUID()}`,
                kind: 'enterprise',
                label: session.email || session.url,
                baseUrl: session.url,
                credential: session.token,
                email: session.email || '',
                status: 'active',
            });
            console.log(`📦 Migrated legacy enterprise session (${session.email || session.url}) into model_sources`);
        }
        // Migration moved the row into the table; drop the legacy file so a
        // later logout of that source cannot resurrect it.
        await fs.unlink(LEGACY_SESSION_FILE).catch(() => { /* ignore */ });
    } catch (e: any) {
        console.log(`Failed to migrate legacy enterprise session: ${e?.message || e}`);
    }
}

// ---------------------------------------------------------------------------
// Enterprise sources (model_sources table)
// ---------------------------------------------------------------------------

function rowToSource(row: ModelSourcesModel): EnterpriseSource {
    return {
        id: row.id,
        kind: 'enterprise',
        label: row.label || row.email || row.baseUrl,
        baseUrl: row.baseUrl,
        credential: row.credential,
        email: row.email || '',
        status: (row.status as SourceStatus) || 'active',
        savedAt: row.createdAt?.getTime(),
    };
}

/** Persist a validity flag for one source (e.g. after upstream verification). */
export async function setSourceStatus(id: string, status: SourceStatus): Promise<void> {
    try {
        await ModelSources.update({ status }, { where: { id } });
    } catch { /* ignore */ }
}

export async function listEnterpriseSources(): Promise<EnterpriseSource[]> {
    await migrateLegacyEnterpriseSession();
    const rows = await ModelSources.findAll({ order: [['createdAt', 'ASC']] });
    return rows.map(rowToSource);
}

export async function listActiveEnterpriseSources(): Promise<EnterpriseSource[]> {
    const all = await listEnterpriseSources();
    return all.filter((s) => s.status === 'active');
}

/**
 * The "default" enterprise source — the most recently connected one. Used by
 * the pre-source call sites (workspace-remote, images, file, wiki, auth
 * plugin fallback) so their behavior matches "the enterprise I just logged
 * into".
 */
export async function getDefaultEnterpriseSource(): Promise<EnterpriseSource | null> {
    await migrateLegacyEnterpriseSession();
    const rows = await ModelSources.findAll();
    if (rows.length === 0) return null;
    const active = rows.filter((r: ModelSourcesModel) => (r.status || 'active') === 'active');
    const pool = active.length > 0 ? active : rows;
    const latest = pool.reduce((a: ModelSourcesModel, b: ModelSourcesModel) =>
        ((a.updatedAt?.getTime() ?? 0) >= (b.updatedAt?.getTime() ?? 0) ? a : b));
    return rowToSource(latest);
}

export interface UpsertEnterpriseInput {
    url: string;
    email: string;
    token: string;
    label?: string;
}

/** Login to an enterprise server = upsert one source row (match by url+email). */
export async function upsertEnterpriseSource(input: UpsertEnterpriseInput): Promise<EnterpriseSource> {
    await migrateLegacyEnterpriseSession();
    const url = input.url.trim().replace(/\/+$/, '');
    const email = (input.email || '').toLowerCase().trim();
    const existing = await ModelSources.findOne({ where: { baseUrl: url, email } });
    if (existing) {
        await existing.update({
            credential: input.token,
            status: 'active',
            label: input.label || existing.label || email || url,
        });
        return rowToSource(existing);
    }
    const row = await ModelSources.create({
        id: `ent:${randomUUID()}`,
        kind: 'enterprise',
        label: input.label || email || url,
        baseUrl: url,
        credential: input.token,
        email,
        status: 'active',
    });
    return rowToSource(row);
}

/** Remove one enterprise source by id. Built-in ids are ignored. */
export async function removeSource(id: string): Promise<void> {
    if (!id || !id.startsWith('ent:')) return;
    await ModelSources.destroy({ where: { id } });
    // 登出企业账号后立即注销对应 relay 隧道，不等 15s reconcile 周期
    // （docs 6.2：桌面端登出企业账号时自动注销 relay 通道）。动态 import
    // 避免静态循环依赖（relay/manager 依赖本模块的 listActiveEnterpriseSources）。
    try {
        const { relayTunnelManager } = await import('../relay/manager');
        void relayTunnelManager.reconcile();
    } catch { /* relay 模块不可用时忽略（周期 reconcile 兜底） */ }
}

/** Drop the default (most recent) enterprise source — legacy logout entry point. */
export async function clearDefaultEnterpriseSource(): Promise<void> {
    const def = await getDefaultEnterpriseSource();
    if (def) {
        await removeSource(def.id);
    }
}

/**
 * Resolve a source id to its execution endpoint. 'enterprise' is accepted as
 * a legacy alias for the default enterprise source. Returns null when the id
 * is unknown (caller decides how to fall back).
 */
export async function resolveSource(id?: string): Promise<ResolvedSource | null> {
    if (!id) return null;
    if (id === LOCAL_SOURCE_ID) {
        return { id, kind: 'local', label: '本地', baseUrl: '', credential: '', email: '' };
    }
    if (id === SALLY_SOURCE_ID) {
        const { hasToken, getCachedUserState } = await import('./online-auth');
        const online = await hasToken();
        const state = await getCachedUserState();
        return {
            id,
            kind: 'sally',
            label: 'Sally',
            baseUrl: '',
            credential: '',
            email: online ? state?.email || '' : '',
        };
    }
    if (id === 'enterprise') {
        const def = await getDefaultEnterpriseSource();
        return def ? { id: def.id, kind: 'enterprise', label: def.label, baseUrl: def.baseUrl, credential: def.credential, email: def.email } : null;
    }
    if (!id.startsWith('ent:')) return null;
    await migrateLegacyEnterpriseSession();
    const row = await ModelSources.findOne({ where: { id } });
    return row
        ? { id: row.id, kind: 'enterprise', label: row.label || row.email || row.baseUrl, baseUrl: row.baseUrl, credential: row.credential, email: row.email || '' }
        : null;
}

/** All sources for display/management (no credentials). */
export async function listSources(): Promise<ModelSourceInfo[]> {
    const sources: ModelSourceInfo[] = [
        { id: LOCAL_SOURCE_ID, kind: 'local', label: '本地', baseUrl: '', email: '', status: 'active' },
    ];
    try {
        const { hasToken, getCachedUserState } = await import('./online-auth');
        const online = await hasToken();
        const state = online ? await getCachedUserState() : null;
        sources.push({
            id: SALLY_SOURCE_ID,
            kind: 'sally',
            label: 'Sally',
            baseUrl: '',
            email: state?.email || '',
            status: online ? 'active' : 'inactive',
        });
    } catch {
        sources.push({ id: SALLY_SOURCE_ID, kind: 'sally', label: 'Sally', baseUrl: '', email: '', status: 'inactive' });
    }
    const enterprises = await listEnterpriseSources();
    sources.push(...enterprises.map(({ credential, ...rest }) => rest));
    return sources;
}

/** listSources with upstream validity verification for enterprise sources. */
export async function listSourcesWithValidity(): Promise<ModelSourceInfo[]> {
    const sources = await listSources();
    const { verifySourceById } = await import('./enterprise-auth');
    await Promise.all(
        sources
            .filter((s) => s.kind === 'enterprise')
            .map(async (s) => {
                const verified = await verifySourceById(s.id);
                s.status = verified ? 'active' : 'error';
            }),
    );
    return sources;
}

/** Result of a password login attempt against an enterprise server. */
export interface LoginResult {
    ok: boolean;
    token?: string;
    message?: string;
}

/** Password login against an enterprise server. Returns the JWT on success. */
export async function loginEnterpriseServer(
    url: string,
    email: string,
    password: string,
): Promise<LoginResult> {
    const resp = await fetch(`${url.replace(/\/+$/, '')}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
        signal: AbortSignal.timeout(20000),
    });
    const result: any = await resp.json().catch(() => null);
    const token = result?.code === 0
        ? (typeof result.data === 'string' ? result.data : result.data?.token)
        : undefined;
    if (!token) {
        return { ok: false, message: result?.message || 'Enterprise login failed' };
    }
    return { ok: true, token };
}

/** Result of the full connect flow. */
export interface ConnectResult {
    ok: boolean;
    source?: EnterpriseSource;
    token?: string;
    code?: number;
    message?: string;
}

/** Full connect flow: login → upsert source → enforce Sally mutual exclusion. */
export async function connectEnterpriseSource(input: {
    url: string;
    email: string;
    password: string;
    label?: string;
}): Promise<ConnectResult> {
    const url = (input.url || '').trim().replace(/\/+$/, '');
    const email = (input.email || '').toLowerCase().trim();
    if (!url || !/^https?:\/\//i.test(url) || !email || !input.password) {
        return { ok: false, code: 400, message: 'Missing or invalid url / email / password' };
    }
    try {
        const result = await loginEnterpriseServer(url, email, input.password);
        if (!result.ok) {
            return { ok: false, code: 401, message: result.message };
        }
        const source = await upsertEnterpriseSource({ url, email, token: result.token!, label: input.label });
        // Sally activation and enterprise sources are mutually exclusive.
        await clearSallyActivation();
        const { invalidateEnterpriseAuthCache } = await import('../plugins/auth');
        invalidateEnterpriseAuthCache();
        return { ok: true, source, token: result.token };
    } catch (e: any) {
        return { ok: false, code: 502, message: `Failed to connect to enterprise server: ${e?.message || e}` };
    }
}

// ---------------------------------------------------------------------------
// Mutual exclusion: Sally activation (online token / offline license) and the
// enterprise sources are mutually exclusive. Lives here (service layer) so
// both the auth routes and enterprise-source registration can call it.
// ---------------------------------------------------------------------------

export async function clearSallyActivation(): Promise<void> {
    const { hasToken, clearToken } = await import('./online-auth');
    const online = await hasToken();
    if (online) {
        await clearToken();
    }
    const { deleteAccessKey } = await import('./access');
    const { SYSTEM_ACTIVATION_KEY } = await import('../plugins/auth');
    await deleteAccessKey(SYSTEM_ACTIVATION_KEY);
    const { invalidateActivationCache } = await import('../plugins/auth');
    invalidateActivationCache();
    const { invalidateUserLicenseCache } = await import('../routes/user');
    invalidateUserLicenseCache();
}
