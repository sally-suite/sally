/**
 * Registry mapping server-pushed UI card names ('ui.card' events) to React
 * card components. Extension point for server-side tools that render chat
 * cards: a tool calls ui.showCard('name', data) on the server; the frontend
 * looks the name up here. Unregistered names degrade to a plain message.
 * @module components/card-registry
 */

import type React from 'react';

export type ServerCardComponent = React.ComponentType<{ data: any; title?: string }>;

const registry = new Map<string, ServerCardComponent>();

export function registerServerCard(name: string, component: ServerCardComponent): void {
  registry.set(name, component);
}

export function getServerCard(name: string): ServerCardComponent | undefined {
  return registry.get(name);
}