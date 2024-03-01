import { uuid } from "chat-list/utils";

export class Memory<T> extends Array<T> {
    public id: string;
    constructor() {
        super();
        this.id = uuid();
    }
    reset() {
        this.id = uuid();
        this.length = 0;
    }
    push(element: T) {
        return super.push(element);
    }
}