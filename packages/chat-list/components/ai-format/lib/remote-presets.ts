import { getToken } from "chat-list/local/local";
import type { PresetConfig } from "./types"
import { SHEET_CHAT_SITE } from "chat-list/config/site"

/**
 * 从企业版服务端拉取管理端维护的排版模板。
 * 兼容性：任何失败（非企业后端、网络错误、空数据）都返回 [],
 * 由调用方继续使用内置默认配置，不影响 C 端用户。
 */
export async function fetchRemotePresets(): Promise<PresetConfig[]> {
  try {
    const base = SHEET_CHAT_SITE || (typeof window !== 'undefined' ? window.location.origin : '');
    if (!base) return [];
    const token = await getToken();
    const res = await fetch(`${base}/api/format-presets`, {
      method: 'GET',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
       },
    });
    if (!res.ok) return [];
    const json = await res.json();
    const list = Array.isArray(json?.data) ? json.data : [];
    return list
      .filter((item: any) => item && item.id && item.elements)
      .map((item: any) => ({
        id: String(item.id),
        name: item.name || String(item.id),
        description: item.description || '',
        elements: item.elements,
      })) as PresetConfig[];
  } catch (error) {
    console.warn('Failed to load remote format presets, using built-in presets.', error);
    return [];
  }
}