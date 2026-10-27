import React, { useEffect, useRef } from 'react';
import docApi from '@api/doc';
import useChatState from 'chat-list/hook/useChatState';
import { hasSelectedTextContext, IPendingImage } from '../components/input-context';

const IMAGE_MARKDOWN_RE = /!\[([^\]]*)\]\(([^)]+)\)/;
const PURE_IMAGE_RE = /!\[[^\]]*\]\([^)]*\)/g;

/**
 * 文本/图片选区上下文管理（Word 与 WPS 共用）。
 *
 * - 文本选区：并入 store（selected_text）
 * - 纯图片选区：只设置局部 pending chip（不进 store，避免选图事件触发全局重渲染），
 *   用户点击 Add image 后才通过 docApi.extractImages 提取并入 store
 */
export function useSelectedImageContext(props: { onSelect?: (text: string) => void }) {
    const { onSelect } = props;
    const { dataContextItems, mergeDataContextItems, messages, fileList } = useChatState();
    const lastText = useRef({ text: '' });
    const dataContextItemsRef = useRef(dataContextItems);
    dataContextItemsRef.current = dataContextItems;
    // 待添加的图片选区：局部状态，选图事件不触发全局重渲染
    const [pendingImage, setPendingImage] = React.useState<IPendingImage | null>(null);

    const updateContext = async (eventText?: string) => {
        // registSelectEvent 的回调参数就是 getSelectedText 的结果，直接复用，
        // 避免对同一选区重复发起 API 往返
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
                // 纯图片选区：只设置局部 pending chip（不进 store），
                // 用户点击 Add image 后才提取并入 store
                setPendingImage({ data });
                logTiming();
                return;
            }
            // 文本/混合选择：清掉 pending 图片，按文本上下文处理。
            // 混合选择不建图片 item：模型可根据上下文锚点定位图片，
            // 需要看图时用 read_document（include_images: true）按锚点提取。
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

    // 点击 Add image：提取当前选区图片到虚拟文件，并入 store 变为已添加 chip。
    // 路径是内容哈希（同一张图路径必然相同）：已存在则只清 pending，不入 store。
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
            // 注意：不能按占位符字符串去重，否则连续选图事件会被吞掉。
            // 相同文本仍会触发事件；重复加入上下文由 updateContext 内按 items 判断。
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
