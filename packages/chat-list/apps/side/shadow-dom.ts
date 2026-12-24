import { SALLY_ROOT_TAG, SALLY_ROOT_ID } from 'chat-list/config/side';

const tag = SALLY_ROOT_TAG;
const conatinerId = SALLY_ROOT_ID;

export class WritelyContainer extends HTMLElement {
  constructor() {
    super();
    const shadow = this.attachShadow({ mode: 'open' });
    const container = document.createElement('div');
    container.id = conatinerId;
    container.setAttribute('style', 'font-size:16px;');
    shadow.appendChild(container);
  }
}

customElements.define(SALLY_ROOT_TAG, WritelyContainer);

export { tag, conatinerId };