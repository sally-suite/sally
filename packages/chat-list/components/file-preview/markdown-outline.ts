import type { Editor } from '@tiptap/react';

export type OutlineLevel = 1 | 2 | 3;

export interface MarkdownOutlineItem {
    id: string;
    level: OutlineLevel;
    text: string;
    pos?: number;
    line?: number;
}

export function collectOutlineFromEditor(editor: Editor): MarkdownOutlineItem[] {
    const items: MarkdownOutlineItem[] = [];
    editor.state.doc.descendants((node, pos) => {
        if (node.type.name !== 'heading') return;
        const level = Number(node.attrs.level);
        if (level < 1 || level > 3) return;
        const text = node.textContent.trim();
        items.push({
            id: `pos-${pos}`,
            level: level as OutlineLevel,
            text: text || '(空标题)',
            pos,
        });
    });
    return items;
}

export function collectOutlineFromMarkdown(markdown: string): MarkdownOutlineItem[] {
    if (!markdown) return [];
    const items: MarkdownOutlineItem[] = [];
    const lines = markdown.split('\n');
    for (let i = 0; i < lines.length; i++) {
        const m = lines[i].match(/^(#{1,3})\s+(.+?)\s*$/);
        if (!m) continue;
        const text = m[2].replace(/\s+#+\s*$/, '').trim();
        items.push({
            id: `line-${i}`,
            level: m[1].length as OutlineLevel,
            text: text || '(空标题)',
            line: i,
        });
    }
    return items;
}

export function outlineItemAtCursor(items: MarkdownOutlineItem[], docPos: number): string | null {
    let active: MarkdownOutlineItem | null = null;
    for (const item of items) {
        if (item.pos === undefined || item.pos > docPos) break;
        active = item;
    }
    return active?.id ?? null;
}

export function scrollEditorToOutlineItem(editor: Editor, item: MarkdownOutlineItem): void {
    if (item.pos === undefined) return;
    const target = item.pos + 1;
    editor.chain().focus().setTextSelection(target).run();
    try {
        const dom = editor.view.nodeDOM(item.pos);
        if (dom instanceof HTMLElement) {
            dom.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return;
        }
    } catch {
        // nodeDOM may throw for invalid pos in rare race
    }
    editor.commands.scrollIntoView();
}
