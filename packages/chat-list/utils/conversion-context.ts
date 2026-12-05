import { WordStyleConfig } from 'chat-list/types/word-style';

// 1. 定义转换上下文类
export class ConversionContext {
    private currentListId: number = 0;
    private globalIdList: number[] = [];
    private listStateMap = new Map<string, { currentNumber: number, isOrdered: boolean }>();
    private hyperlinks: Array<{ id: string, url: string }> = [];
    private images: Array<{ id: string, base64: string, imageType: string }> = [];
    private comments: Array<{ id: string, author?: string, date?: string, text: string, parentId?: string, durableId: string }> = [];
    private footnotes: Array<{ id: string, text: string }> = [];
    private endnotes: Array<{ id: string, text: string }> = [];
    private nextFootnoteId: number = 1;
    private nextEndnoteId: number = 1;
    private style: WordStyleConfig = {};
    private revisionId: number = 0;

    generateNewListId(): number {
        const listId = Math.floor(Date.now() + Math.random() * 1000);
        this.globalIdList.push(listId);
        return listId;
    }

    getOrCreateListState(listId: number, level: number, isOrdered: boolean, startValue?: number) {
        const stateKey = `${listId}-${level}`;

        if (!this.listStateMap.has(stateKey)) {
            this.listStateMap.set(stateKey, {
                currentNumber: startValue || 1,
                isOrdered
            });
        }

        const state = this.listStateMap.get(stateKey)!;
        if (startValue !== undefined) {
            state.currentNumber = startValue;
        }

        return {
            listId: listId,
            currentNumber: state.currentNumber
        };
    }

    incrementListNumber(listId: number, level: number) {
        const stateKey = `${listId}-${level}`;
        const state = this.listStateMap.get(stateKey);
        if (state && state.isOrdered) {
            state.currentNumber++;
        }
    }

    addHyperlink(id: string, url: string) {
        this.hyperlinks.push({ id, url });
    }

    addImage(id: string, base64: string, imageType: string) {
        this.images.push({ id, base64, imageType });
    }

    getGlobalIdList(): number[] {
        return this.globalIdList;
    }

    getHyperlinks() {
        return this.hyperlinks;
    }

    getImages() {
        return this.images;
    }
    addComment(comment: { id: string, author?: string, date?: string, text: string, parentId?: string, durableId: string }) {
        this.comments.push(comment);
    }
    getComments() {
        return this.comments;
    }
    addNote(kind: 'footnote' | 'endnote', existingId: string | null, text: string): string {
        const store = kind === 'footnote' ? this.footnotes : this.endnotes;

        // 引用已有 id 且无新内容：直接返回原 id，不写入 footnotes.xml
        if (existingId && !text) {
            return existingId;
        }

        // 有 existingId 也有 text：替换/更新内容
        if (existingId && text) {
            const existing = store.find(n => n.id === existingId);
            if (existing) {
                existing.text = text;
                return existingId;
            }
            store.push({ id: existingId, text });
            return existingId;
        }

        // 新增：自动分配 id（Word 保留 0 和 -1 给分隔线，从 1 开始）
        const id = String(kind === 'footnote' ? this.nextFootnoteId++ : this.nextEndnoteId++);
        store.push({ id, text });
        return id;
    }

    getFootnotes() {
        return this.footnotes;
    }

    getEndnotes() {
        return this.endnotes;
    }

    setStyle(style: WordStyleConfig) {
        this.style = style;
    }
    getStyle() {
        return this.style;
    }
    generateNextRevisionId(): number {
        return this.revisionId++;
    }
}