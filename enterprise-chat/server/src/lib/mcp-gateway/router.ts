import { getManager } from './manager';
import { loadUserServers } from './user-store';
import {
  listMarketplaceServersForUser,
  parseConnectorServerId,
  sendMarketplaceConnectorRequest,
} from '../../service/mcp-connectors/connector-proxy';

/**
 * MessageRouter
 * Routes incoming HTTP JSON-RPC messages to the correct MCP server managed by MCPServerManager.
 */
class MessageRouter {
  private manager = getManager();

  /**
   * Route a client message to the appropriate MCP server.
   * @param message - parsed JSON-RPC message from HTTP client
   * @returns JSON-RPC response to send back
   */
  async route(message: Record<string, any>, context: Record<string, any> = {}): Promise<Record<string, any>> {
    const { serverId, id, method, params } = message;

    // Special: list all available servers (builtin + user-added)
    if (method === 'gateway/list_servers') {
      const builtinServers = this.manager.listServers().filter((s: any) => !String(s.id).startsWith('connector:'));
      const catalogServers = context.userEmail
        ? await listMarketplaceServersForUser(String(context.userEmail))
        : [];
      const userServers = await loadUserServers();
      const userServerInfos = userServers.map((us) => ({
        id: us.id,
        name: us.name,
        description: us.description || '',
        tag: us.tag || 'default',
        locale: null as string | null,
        type: 'streamable-http' as const,
        status: 'connected' as const,
        capabilities: null,
        enabled: true,
        authRequired: us.authRequired,
        authWebsite: us.authWebsite,
      }));
      // Deduplicate: user servers may already be registered in manager via syncUserServersToManager
      const managerIds = new Set([
        ...builtinServers.map((s: any) => s.id),
        ...catalogServers.map((s: any) => s.id),
      ]);
      const uniqueUserServers = userServerInfos.filter((us) => !managerIds.has(us.id));
      return {
        jsonrpc: '2.0',
        id,
        result: { servers: [...builtinServers, ...catalogServers, ...uniqueUserServers] },
      };
    }

    // Special: start a server on demand
    if (method === 'gateway/start_server') {
      const { serverId: targetId } = params || {};
      try {
        await this.manager.start(targetId);
        return { jsonrpc: '2.0', id, result: { ok: true } };
      } catch (err: any) {
        return this._error(id, -32000, err.message);
      }
    }

    // Special: list tools from a target server
    if (method === 'gateway/list_tools') {
      const { serverId: targetId } = params || {};
      if (!targetId) return this._error(id, -32602, 'Missing "params.serverId"');

      try {
        if (parseConnectorServerId(targetId) && context.userEmail) {
          const result = await sendMarketplaceConnectorRequest(
            String(context.userEmail),
            targetId,
            'tools/list',
            {},
            { passthroughAuthHeaders: context.passthroughAuthHeaders }
          );
          return { jsonrpc: '2.0', id, result };
        }
        const result = await this.manager.sendRequest(
          targetId,
          'tools/list',
          {},
          undefined,
          { passthroughAuthHeaders: context.passthroughAuthHeaders, userEmail: context.userEmail }
        );
        return { jsonrpc: '2.0', id, result };
      } catch (err: any) {
        return this._error(id, -32000, err.message);
      }
    }

    // All other methods: forward to the target MCP server
    if (!serverId) {
      return this._error(id, -32600, 'Missing "serverId" in request');
    }

    try {
      if (parseConnectorServerId(serverId) && context.userEmail) {
        const result = await sendMarketplaceConnectorRequest(
          String(context.userEmail),
          serverId,
          method,
          params,
          { passthroughAuthHeaders: context.passthroughAuthHeaders }
        );
        return { jsonrpc: '2.0', id, result };
      }
      const result = await this.manager.sendRequest(
        serverId,
        method,
        params,
        undefined,
        {
          passthroughAuthHeaders: context.passthroughAuthHeaders,
          userEmail: context.userEmail,
          projectId: context.projectId,
        }
      );
      return { jsonrpc: '2.0', id, result };
    } catch (err: any) {
      return this._error(id, -32000, err.message);
    }
  }

  private _error(id: any, code: number, message: string): Record<string, any> {
    return { jsonrpc: '2.0', id, error: { code, message } };
  }
}

export { MessageRouter };
export default MessageRouter;
