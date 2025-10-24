import { WordStyleConfig } from "@/types/word-style";

// 1. 定义转换上下文类
export class ConversionContext {
    private currentListId: number = 0;
    private globalIdList: number[] = [];
    private listStateMap = new Map<string, { currentNumber: number, isOrdered: boolean }>();
    private hyperlinks: Array<{ id: string, url: string }> = [];
    private images: Array<{ id: string, base64: string, imageType: string }> = [];
    private style: WordStyleConfig = {};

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
    setStyle(style: WordStyleConfig) {
        this.style = style;
    }
    getStyle() {
        return this.style;
    }
}
