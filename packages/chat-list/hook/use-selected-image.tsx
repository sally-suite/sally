import { useEffect, useRef, useState } from 'react';
import docApi from '@api/doc';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { hasSelectedTextContext, IPendingImage } from '../components/input-context';

const IMAGE_MARKDOWN_RE = /!\[([^\]]*)\]\(([^)]+)\)/;
const PURE_IMAGE_RE = /!\[[^\]]*\]\([^)]*\)/g;

/**
 * Selection context for text and images (shared by Word and WPS).
 *
 * - Text: merged into store (selected_text)
 * - Image-only: local pending chip until the user clicks Add image (docApi.extractImages)
 */
export function useSelectedImageContext(props: { onSelect?: (text: string) => void }) {
    const { onSelect } = props;
    const dataContextItems = useComposerStore((s) => s.dataContextItems);
    const mergeDataContextItems = useComposerStore((s) => s.mergeDataContextItems);
    const fileList = useComposerStore((s) => s.fileList);
    const messages = useSessionStore((s) => s.messages);
    const lastText = useRef({ text: '' });
    const dataContextItemsRef = useRef(dataContextItems);
    dataContextItemsRef.current = dataContextItems;
    const [pendingImage, setPendingImage] = useState<IPendingImage | null>(null);

    const updateContext = async (eventText?: string) => {
        // registSelectEvent passes getSelectedText result; reuse it to avoid duplicate API calls
        const t0 = performance.now();
        const selectedText = eventText ?? await docApi.getSelectedText();
        const t1 = performance.now();
        let data = '';
        if (selectedText?.trim()) {
            data += `${selectedText}`;
        }
        if (data) {
            const logTiming = () => {
                const t2 = performance.now();
                const imgs = (data.match(/!\[[^\]]*\]\([^)]*\)/g) || []).length;
                console.log(`[selected-ctx] fetch=${(t1 - t0).toFixed(1)}ms store=${(t2 - t1).toFixed(1)}ms total=${(t2 - t0).toFixed(1)}ms imgs=${imgs} len=${data.length} @${new Date().toISOString().slice(17, 23)}`);
            };
            if (IMAGE_MARKDOWN_RE.test(data) && data.replace(PURE_IMAGE_RE, '').trim() === '') {
                // Image-only: pending chip until Add image extracts into store
                setPendingImage({ data });
                logTiming();
                return;
            }
            // Text or mixed selection: clear pending image; mixed uses text context
            // (model can use read_document include_images for images via anchors).
            setPendingImage(null);
            const alreadyInContext = hasSelectedTextContext(dataContextItemsRef.current, data);
            if (!alreadyInContext) {
                mergeDataContextItems?.([{
                    type: 'selected_text',
                    data,
                    hint: 'The user selected this text in the document.'
                }]);
            }
            logTiming();
        }
    };

    // Add image: extract selection to virtual files; content-hash paths dedupe in store.
    const onAddImage = async () => {
        const extract = (docApi as any).extractImages;
        if (typeof extract !== 'function') {
            console.warn('[selected-ctx] Add image clicked but extractImages is not supported');
            throw new Error('Extracting images is not supported in this environment.');
        }
        console.log('[selected-ctx] Add image clicked, extracting...');
        const t0 = performance.now();
        const images = await extract({ scope: 'selection' });
        console.log(`[selected-ctx] extract done in ${(performance.now() - t0).toFixed(1)}ms count=${images?.length} ${JSON.stringify(images)}`);
        if (!images || images.length === 0) {
            throw new Error('No image found in the selection. Please select the image again.');
        }
        const alreadyInContext = (dataContextItems || []).some((it) =>
            it.type === 'selected_image' && typeof it.data === 'string' && images.some((img: any) => it.data.includes(img.path))
        );
        if (!alreadyInContext) {
            const md = images.map((img: any) => `![${img.name}](${img.path})`).join('\n\n');
            mergeDataContextItems?.([{
                type: 'selected_image',
                data: md,
                hint: 'The user added this image to the context. Use the file path to read it as an image.'
            }]);
            console.log('[selected-ctx] image added to context');
        } else {
            console.log('[selected-ctx] image already in context, skip');
        }
        setPendingImage(null);
    };

    useEffect(() => {
        const unregist = docApi.registSelectEvent((text: string) => {
            // Do not dedupe by placeholder string or consecutive image selections are dropped.
            lastText.current.text = text;
            updateContext(text);
            onSelect?.(text);
        });
        return () => {
            unregist?.();
        };
    }, [fileList]);

    useEffect(() => {
        if (messages.length == 0) {
            lastText.current.text = '';
            updateContext();
        }
    }, [messages]);

    return {
        pendingImage,
        onAddImage,
        onCancelPendingImage: () => setPendingImage(null),
    };
}
