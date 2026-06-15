import { NextRequest, NextResponse } from 'next/server';
import {
    loadUserServers,
    addUserServer,
    getServerAuthHeaders,
} from '@/lib/mcp-gateway/user-store';

/**
 * GET /api/mcp-gateway/user/servers
 * List all user-added MCP server configs, including auth headers for all servers.
 */
export async function GET() {
    try {
        const servers = await loadUserServers();

        // Also load auth headers for all servers (builtin + user)
        // and merge them into the server configs
        const serversWithAuth = await Promise.all(
            servers.map(async (s) => {
                const authHeaders = await getServerAuthHeaders(s.id);
                return {
                    ...s,
                    authHeaders: authHeaders || s.authHeaders,
                };
            })
        );

        return NextResponse.json({ servers: serversWithAuth });
    } catch (err: any) {
        return NextResponse.json(
            { error: `Failed to load user servers: ${err.message}` },
            { status: 500 }
        );
    }
}

/**
 * POST /api/mcp-gateway/user/servers
 * Add a new user MCP server config.
 * Body: { name, description?, tag?, url, authRequired?, authWebsite?, authHeaders? }
 */
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { name, description, tag, url, authRequired, authWebsite, authHeaders } = body;

        if (!name || !url) {
            return NextResponse.json(
                { error: 'Missing required fields: name, url' },
                { status: 400 }
            );
        }

        const server = await addUserServer({
            name,
            description,
            tag,
            url,
            authRequired,
            authWebsite,
            authHeaders,
        });

        return NextResponse.json({ server }, { status: 201 });
    } catch (err: any) {
        return NextResponse.json(
            { error: `Failed to add user server: ${err.message}` },
            { status: 500 }
        );
    }
}
