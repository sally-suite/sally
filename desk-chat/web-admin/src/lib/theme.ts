/**
 * Brand primary color helpers (shared by App bootstrap and the Config page).
 *
 * The admin-configured #RRGGBB color is converted to HSL and exposed as
 * `--brand-*` CSS variables on <html>; `index.css` maps them onto the shadcn
 * tokens via a `.theme-primary` class (with a lightened dark-mode variant).
 */

/** Convert #RRGGBB → [h 0-360, s 0-100, l 0-100]; null when malformed. */
export function hexToHsl(hex: string): [number, number, number] | null {
  const match = /^#([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!match) return null;
  const r = parseInt(match[1].slice(0, 2), 16) / 255;
  const g = parseInt(match[1].slice(2, 4), 16) / 255;
  const b = parseInt(match[1].slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  return [h, s * 100, l * 100];
}

/** Apply the brand color (or remove the override when empty / invalid). */
export function applyPrimaryColor(color: string) {
  const root = document.documentElement;
  const hsl = hexToHsl(color);
  if (!hsl) {
    root.classList.remove('theme-primary');
    return;
  }
  const [h, s, l] = hsl;
  const darkL = Math.min(l + 15, 85);
  const lNorm = l / 100;
  const chroma = (1 - Math.abs(2 * lNorm - 1)) * (s / 100);
  const hp = h / 60;
  const x = chroma * (1 - Math.abs((hp % 2) - 1));
  const [r1, g1, b1] =
    hp < 1 ? [chroma, x, 0] : hp < 2 ? [x, chroma, 0] : hp < 3 ? [0, chroma, x]
    : hp < 4 ? [0, x, chroma] : hp < 5 ? [x, 0, chroma] : [chroma, 0, x];
  const m = lNorm - chroma / 2;
  const luminance = 0.2126 * (r1 + m) + 0.7152 * (g1 + m) + 0.0722 * (b1 + m);
  const fg = luminance > 0.55 ? '222.2 47.4% 11.2%' : '210 40% 98%';

  root.style.setProperty('--brand-primary', `${h} ${s}% ${l}%`);
  root.style.setProperty('--brand-primary-dark', `${h} ${s}% ${darkL}%`);
  root.style.setProperty('--brand-primary-foreground', fg);
  root.style.setProperty('--brand-ring', `${h} ${s}% ${l}%`);
  root.style.setProperty('--brand-ring-dark', `${h} ${s}% ${Math.max(darkL - 12, 20)}%`);
  root.classList.add('theme-primary');
}

/**
 * Read the publicly exposed site config and apply the saved brand color.
 * Failures (e.g. non-enterprise backend) are silently ignored.
 */
export async function applySavedPrimaryColor() {
  try {
    const res = await fetch('/api/site/config');
    if (!res.ok) return;
    const json: any = await res.json();
    const color = (json?.data?.primary_color || json?.primary_color || '').trim();
    if (color) applyPrimaryColor(color);
  } catch {
    // ignore — keep the default admin theme
  }
}

/** Preset swatches shown in the Config page. */
export const PRESET_PRIMARY_COLORS = [
  '#22c55e',
  '#446995',
  '#0ea5e9',
  '#6366f1',
  '#8b5cf6',
  '#ec4899',
  '#f59e0b',
  '#ef4444',
];

// ---------------------------------------------------------------------------
// 主题模式（light / dark / system）。与聊天端 ThemeProvider 共用同一个
// localStorage key（vite-ui-theme），保证 Electron 主窗口内整页跳转到 /admin
// 时明暗状态不跳变。
// ---------------------------------------------------------------------------

export type ThemeMode = 'light' | 'dark' | 'system';

export const THEME_STORAGE_KEY = 'vite-ui-theme';

function isThemeMode(value: string | null): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'system';
}

export function getStoredThemeMode(): ThemeMode {
  const value = typeof window !== 'undefined' ? localStorage.getItem(THEME_STORAGE_KEY) : null;
  return isThemeMode(value) ? value : 'system';
}

/** Apply the resolved mode as a `dark` / `light` class on <html>. */
export function applyThemeMode(mode: ThemeMode) {
  const root = document.documentElement;
  const prefersDark =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = mode === 'dark' || (mode === 'system' && prefersDark);
  root.classList.toggle('dark', dark);
  root.classList.toggle('light', !dark);
}

export function setThemeMode(mode: ThemeMode) {
  localStorage.setItem(THEME_STORAGE_KEY, mode);
  applyThemeMode(mode);
}

const THEME_ORDER: ThemeMode[] = ['light', 'dark', 'system'];

export function nextThemeMode(mode: ThemeMode): ThemeMode {
  return THEME_ORDER[(THEME_ORDER.indexOf(mode) + 1) % THEME_ORDER.length];
}

let systemListenerBound = false;

/** Bootstrap on app mount: resolve stored mode and follow OS changes. */
export function initThemeMode() {
  applyThemeMode(getStoredThemeMode());
  if (systemListenerBound || typeof window === 'undefined') return;
  systemListenerBound = true;
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    applyThemeMode(getStoredThemeMode());
  });
}
