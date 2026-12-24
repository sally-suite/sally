/**
 * Registry for all built-in MCP services.
 * Each builtin service must be registered here.
 */

import type { BuiltinMCPService } from './types';
import { createDeepSeekSearchService } from './deepseek-search/index';
import { createFeishuDocsService } from './feishu-docs/index';
import { createPaperSearchService } from './paper-search/index';
/**
 * Map of service ID -> service instance.
 * Populated at startup.
 */
const builtinServices = new Map<string, BuiltinMCPService>();

/**
 * Initialize all builtin MCP services.
 * Called once on server startup.
 */
export function initBuiltinServices(): void {
  const services: BuiltinMCPService[] = [
    createPaperSearchService(),
    createDeepSeekSearchService(),
    createFeishuDocsService(),
  ];

  for (const service of services) {
    builtinServices.set(service.id, service);
  }

  console.log(`[builtin-mcp] Initialized ${services.length} builtin MCP service(s)`);
}

/**
 * Get a builtin MCP service by its ID.
 */
export function getBuiltinService(id: string): BuiltinMCPService | undefined {
  return builtinServices.get(id);
}

/**
 * Check if a service ID corresponds to a builtin service.
 */
export function isBuiltinService(id: string): boolean {
  return builtinServices.has(id);
}

/**
 * List all registered builtin services.
 */
export function listBuiltinServices(): BuiltinMCPService[] {
  return Array.from(builtinServices.values());
}