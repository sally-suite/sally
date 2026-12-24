import { SHEET_CHAT_SITE } from 'chat-list/config/site';

export function getMcpProxyBaseUrl(): string | undefined {
  return SHEET_CHAT_SITE || undefined;
}
