import { getToken } from "chat-list/local/local";
import type { PresetConfig } from "./types"
import { SHEET_CHAT_SITE } from "chat-list/config/site"

/** Fetch enterprise format presets; returns [] on any failure. */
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