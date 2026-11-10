import { SHEET_CHAT_SITE } from 'chat-list/config/site';
import { getScopedApiOrigin } from 'chat-list/config/site-scoped';

export function getMcpProxyBaseUrl(): string | undefined {
  const scoped = getScopedApiOrigin();
  if (scoped) return scoped;
  return SHEET_CHAT_SITE || undefined;
}
