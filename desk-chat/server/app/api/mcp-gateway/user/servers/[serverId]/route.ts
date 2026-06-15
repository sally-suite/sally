import { NextRequest, NextResponse } from 'next/server';
import {
    updateUserServer,
    removeUserServer,
    setServerAuthHeaders,
    getServerAuthHeaders,
} from '@/lib/mcp-gateway/user-store';
import { getManager } from '@/lib/mcp-gateway/manager';

/**
 * GET /api/mcp-gateway/user/servers/[serverId]
 * Get auth headers for a specific server (builtin or user).
 */
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ serverId: string }> }
) {
    try {
        const { serverId } = await params;
        const authHeaders = await getServerAuthHeaders(serverId);
        return NextResponse.json({ serverId, authHeaders });
    } catch (err: any) {
        return NextResponse.json(
            { error: `Failed to get server auth headers: ${err.message}` },
            { status: 500 }
        );
    }
}

/**
 * PUT /api/mcp-gateway/user/servers/[serverId]
 * Update a user MCP server config, or update auth headers for any server (builtin or user).
 * Body: { name?, description?, tag?, url?, authRequired?, authWebsite?, authHeaders? }
 */
export async function PUT(
    request: NextRequest,
    { params }: { params: Promise<{ serverId: string }> }
) {
    try {
        const { serverId } = await params;
        const body = await request.json();
        const { name, description, tag, url, authRequired, authWebsite, authHeaders } = body;

        // If authHeaders is provided, persist to mcp-auth-headers.json for ALL servers
        if (authHeaders !== undefined) {
            await setServerAuthHeaders(serverId, authHeaders);

            // Also update the server config in MCPServerManager so it takes effect immediately
            const manager = getManager();
            const existingConfig = manager.getServerConfig(serverId);
            if (existingConfig) {
                const updatedConfig = {
                    ...existingConfig,
                    auth: {
                        ...(existingConfig.auth || {}),
                        headers: {
                            ...(existingConfig.auth?.headers || {}),
                            ...authHeaders,
                        },
                    },
                };
                await manager.registerOrUpdate(updatedConfig);
            }
        }

        // Try to update as a user server (may fail if it's a builtin server, that's ok)
        const updates: Record<string, any> = {};
        if (name !== undefined) updates.name = name;
        if (description !== undefined) updates.description = description;
        if (tag !== undefined) updates.tag = tag;
        if (url !== undefined) updates.url = url;
        if (authRequired !== undefined) updates.authRequired = authRequired;
        if (authWebsite !== undefined) updates.authWebsite = authWebsite;
        if (authHeaders !== undefined) updates.authHeaders = authHeaders;

        let server = null;
        if (Object.keys(updates).length > 0) {
            server = await updateUserServer(serverId, updates);
        }

        // Return the persisted auth headers for confirmation
        const persistedHeaders = await getServerAuthHeaders(serverId);

        return NextResponse.json({
            server: server || { id: serverId, authHeaders: persistedHeaders },
            authHeaders: persistedHeaders,
        });
    } catch (err: any) {
        return NextResponse.json(
            { error: `Failed to update server: ${err.message}` },
            { status: 500 }
        );
    }
}

/**
 * DELETE /api/mcp-gateway/user/servers/[serverId]
 * Remove a user MCP server config.
 */
export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ serverId: string }> }
) {
    try {
        const { serverId } = await params;
        const removed = await removeUserServer(serverId);
        if (!removed) {
            return NextResponse.json(
                { error: 'Server not found' },
                { status: 404 }
            );
        }

        return NextResponse.json({ success: true });
    } catch (err: any) {
        return NextResponse.json(
            { error: `Failed to remove user server: ${err.message}` },
            { status: 500 }
        );
    }
}
