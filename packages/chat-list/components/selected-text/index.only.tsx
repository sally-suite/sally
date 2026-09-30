import React, { useEffect, useRef } from 'react';
import docApi from '@api/doc';
import useChatState from 'chat-list/hook/useChatState';
import InputContext, { IPendingImage } from '../input-context';

interface ISelectedTextProps {
    onSelect?: (text: string) => void;
}

const IMAGE_MARKDOWN_RE = /!\[([^\]]*)\]\(([^)]+)\)/;
const PURE_IMAGE_RE = /!\[[^\]]*\]\([^)]*\)/g;

export default function index(props: ISelectedTextProps) {
    const { onSelect } = props;
    const { dataContextItems, mergeDataContextItems, removeDataContextItemByType, messages, fileList } = useChatState();
    const lastText = useRef({ text: '' });
    // 待添加的图片选区：局部状态，不进 store，选图事件不触发全局重渲染。
    // data 缓存的是已落盘图片的真实 markdown（![image1](path)），
    // 点击 Add image 时直接入 store，无需再调编辑器 API。
    const [pendingImage, setPendingImage] = React.useState<IPendingImage | null>(null);

    const updateContext = async (eventText?: string) => {
        // registSelectEvent 的回调参数就是 getSelectedText 的结果，直接复用
        const selectedText = eventText ?? await docApi.getSelectedText();
        let data = '';
        if (selectedText?.trim()) {
            data += `${selectedText}`;
        }
        if (data) {
            if (IMAGE_MARKDOWN_RE.test(data) && data.replace(PURE_IMAGE_RE, '').trim() === '') {
                // 纯图片选区（占位符文本）：只设置局部 pending chip（不进 store），
                // 用户点击 Add image 后才提取并入 store
                setPendingImage({ data });
                return;
            }
            // 文本/混合选择：清掉 pending 图片，按文本上下文处理。
            // 混合选择不建图片 item：模型可根据上下文锚点定位图片，
            // 需要看图时用 read_document（include_images: true）按锚点提取。
            setPendingImage(null);
            mergeDataContextItems?.([{
                type: 'selected_text',
                data,
                hint: 'The user selected this text in the document.'
            }]);
            return;
        }

        // ONLYOFFICE：选中图片时 GetSelectedText 返回空文本。
        // 直接 extractImages（探测 + 落盘一次完成，base64 只跨一次 bridge），
        // 拿到真实路径缓存到 pending chip；用户点 Add image 时零开销入 store。
        try {
            const extract = (docApi as any).extractImages;
            if (typeof extract === 'function') {
                const images = await extract({ scope: 'selection' });
                if (images && images.length > 0) {
                    const md = images.map((img: any) => `![${img.name}](${img.path})`).join('\n\n');
                    setPendingImage({ data: md });
                    return;
                }
            }
        } catch (e) {
            // 非图片选区或探测失败，按普通选区处理
        }
        setPendingImage(null);
    };

    const onDeselect = async () => {
        await docApi.deselect();
        removeDataContextItemByType?.('selected_text');
        setPendingImage(null);
    };

    // 点击 Add image：pending 阶段图片已落盘（extractImages 已完成），
    // 这里直接把缓存的 markdown 并入 store 变为已添加 chip，无需再调编辑器 API。
    // 路径是内容哈希（同一张图路径必然相同）：已存在则只清 pending，不入 store。
    const onAddImage = async () => {
        if (!pendingImage?.data) {
            throw new Error('No image found in the selection. Please select the image again.');
        }
        const alreadyInContext = (dataContextItems || []).some((it) =>
            it.type === 'selected_image' && typeof it.data === 'string' && it.data === pendingImage.data
        );
        if (!alreadyInContext) {
            mergeDataContextItems?.([{
                type: 'selected_image',
                data: pendingImage.data,
                hint: 'The user added this image to the context. Use the file path to read it as an image.'
            }]);
        }
        setPendingImage(null);
    };

    useEffect(() => {
        const unregist = docApi.registSelectEvent((text: string) => {
            // 注意：不能按占位符字符串去重，否则连续选图事件会被吞掉。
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

    return (
        <InputContext
            pendingImage={pendingImage}
            onAddImage={onAddImage}
            onCancelPendingImage={() => setPendingImage(null)}
        />
    );
}
