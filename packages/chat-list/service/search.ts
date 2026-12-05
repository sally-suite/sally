/* eslint-disable @typescript-eslint/no-this-alias */
// Lunr.js index

import { chunkText } from 'chat-list/utils/file';
import lunr from 'lunr';

// let index;
// export const createIndex = () => {
//   lunr(function () {
//     this.field('title');
//     this.field('content');
//     // Additional indexed fields
//     idx = this;
//   });
//   return idx;
// }


let store: any;
let idx: any;
export const buildStore = () => {
  if (store) {
    return store;
  }
  idx = lunr(function () {
    this.ref('name');
    this.field('content');
    store = this;
  });
  return store;
};

export const addIndex = (name: string, chunks: any[]) => {
  // Add documents to the index
  const store = buildStore();
  chunks.forEach((content, i) => {
    store.add({
      name: name + i,
      content
    });
  });
  // 
};

export const search = (keyword: string, content: string) => {
  // Run the search
  const chunks = chunkText(content, 1000);
  const idx = lunr(function () {
    this.ref('id');
    this.field('content');
    chunks.forEach((content, i) => {
      this.add({
        id: i,
        content
      });
    });
  });
  const results: any[] = idx.search(keyword);
  const list = results.slice(0, 3).map((p: any) => chunks[p.ref]);
  return list.join('\n');
};





