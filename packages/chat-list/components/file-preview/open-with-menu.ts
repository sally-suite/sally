import type { OpenableApp } from './use-open-with';
import wordImg from 'chat-list/assets/img/word.png';
import excelImg from 'chat-list/assets/img/excel.png';
import powerpointImg from 'chat-list/assets/img/powerpoint.png';
import pdfImg from 'chat-list/assets/img/pdf.png';
import chromeImg from 'chat-list/assets/img/chrome-48.png';
import textImg from 'chat-list/assets/img/text.png';

/** 系统无法提供图标时的兜底：按应用名称映射到本地资源图标 */
const APP_NAME_ICON_PATTERNS: Array<[RegExp, string]> = [
    [/word/i, wordImg],
    [/excel|sheet/i, excelImg],
    [/powerpoint|power ?point|keynote/i, powerpointImg],
    [/pdf/i, pdfImg],
    [/chrome|safari|edge|firefox|browser/i, chromeImg],
    [/text|notepad|code|edit/i, textImg],
];

export const fallbackAppIcon = (name: string): string | null =>
    APP_NAME_ICON_PATTERNS.find(([re]) => re.test(name))?.[1] || null;

interface OpenWithMenuOptions {
    /** 除默认应用外的候选应用列表 */
    apps: OpenableApp[];
    error: string | null;
    theme: 'dark' | 'light';
    onPick: (app: OpenableApp) => void;
}

/**
 * 在 ofv 工具栏右下方弹出「用其他应用打开」浮层菜单。
 * 纯命令式 DOM 实现，不依赖 React 渲染。
 */
export function openOpenWithMenu(options: OpenWithMenuOptions): void {
    const { apps, error, theme, onPick } = options;
    const dark = theme === 'dark';

    document.querySelectorAll('.sally-openwith-menu').forEach((el) => el.remove());

    const menu = document.createElement('div');
    menu.className = 'sally-openwith-menu';
    menu.style.cssText =
        'position:fixed;z-index:100000;min-width:180px;max-height:280px;overflow-y:auto;' +
        `background:${dark ? '#1e293b' : '#ffffff'};` +
        `border:1px solid ${dark ? '#334155' : '#e5e7eb'};border-radius:8px;` +
        'box-shadow:0 8px 24px rgba(0,0,0,.18);padding:4px 0;' +
        `color:${dark ? '#cbd5e1' : '#374151'};font-size:13px;`;

    const closeMenu = () => {
        menu.remove();
        document.removeEventListener('mousedown', onOutside, true);
    };
    const onOutside = (e: MouseEvent) => {
        if (!menu.contains(e.target as Node)) closeMenu();
    };

    const addItem = (
        label: string,
        icon: string | null | undefined,
        onClick?: () => void,
        isError = false,
    ) => {
        const item = document.createElement('div');
        item.style.cssText =
            'padding:6px 12px;display:flex;align-items:center;gap:8px;cursor:' +
            (onClick ? 'pointer' : 'default') +
            ';white-space:nowrap;overflow:hidden;max-width:260px;' +
            (isError ? 'color:#f87171;' : `color:${dark ? '#cbd5e1' : '#374151'};`);
        if (isError) {
            item.textContent = label;
        } else {
            if (icon) {
                const img = document.createElement('img');
                img.src = icon;
                img.alt = '';
                img.style.cssText = 'width:24px;height:24px;object-fit:contain;flex-shrink:0;display:block;';
                item.append(img);
            } else {
                const placeholder = document.createElement('span');
                placeholder.style.cssText =
                    'width:24px;height:24px;border-radius:3px;flex-shrink:0;display:inline-block;' +
                    `background:${dark ? '#475569' : '#e5e7eb'};`;
                item.append(placeholder);
            }
            const text = document.createElement('span');
            text.textContent = label;
            text.style.cssText = 'overflow:hidden;text-overflow:ellipsis;';
            item.append(text);
        }
        if (onClick) {
            item.addEventListener('mouseenter', () => { item.style.background = dark ? '#334155' : '#f3f4f6'; });
            item.addEventListener('mouseleave', () => { item.style.background = 'transparent'; });
            item.addEventListener('click', () => { closeMenu(); onClick(); });
        }
        menu.append(item);
    };

    if (error) {
        addItem(error, null, undefined, true);
    } else if (apps.length === 0) {
        addItem('No other apps available to open this file.', null);
    } else {
        apps.forEach((app) =>
            addItem(app.name, app.icon || fallbackAppIcon(app.name), () => onPick(app)),
        );
    }

    document.body.append(menu);
    const toolbar = document.querySelector('.filumo-toolbar') as HTMLElement | null;
    if (toolbar) {
        const rect = toolbar.getBoundingClientRect();
        menu.style.top = `${rect.bottom + 4}px`;
        menu.style.right = `${Math.max(8, window.innerWidth - rect.right)}px`;
    } else {
        menu.style.top = '48px';
        menu.style.right = '8px';
    }
    document.addEventListener('mousedown', onOutside, true);
}
