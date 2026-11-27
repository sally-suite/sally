import Image from '@tiptap/extension-image';
import { markdownImageDest } from './markdown-images';

/** TipTap 图片：序列化时补块级换行，并对含空格的 src 使用 `![](<...>)` 形式。 */
export const MarkdownImage = Image.extend({
    addStorage() {
        return {
            markdown: {
                serialize(state: { write: (s: string) => void; esc: (s: string) => string; closeBlock: (node: unknown) => void }, node: {
                    attrs: { alt?: string; src?: string; title?: string | null };
                }) {
                    const alt = node.attrs.alt || '';
                    const src = node.attrs.src || '';
                    const title = node.attrs.title;
                    const dest = markdownImageDest(src);
                    const titlePart = title
                        ? ` "${String(title).replace(/"/g, '\\"')}"`
                        : '';
                    state.write(`![${state.esc(alt)}](${dest}${titlePart})`);
                    state.closeBlock(node);
                },
                parse: {
                    // handled by markdown-it
                },
            },
        };
    },
});