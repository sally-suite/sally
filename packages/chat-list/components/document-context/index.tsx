import React from 'react';
import useChatState from 'chat-list/hook/useChatState';
import InputContext from 'chat-list/components/input-context';
import DocSelectText from './doc';
import SlideSelectText from './slide';
import SideSelectText from './side';
import EmailSelectText from './email';
import SheetCheckContext from './sheet';

/**
 * 输入框上方“上下文组件”的统一分发点（全代码库唯一按 docType 判断的地方）。
 *
 * 每个类型一个目录，目录内再用 webpack 构建后缀细分实现：
 *   doc/   -> index.doc / index.word / index.wps / index.vsto / index.chat
 *   slide/ -> index.ppt / index.wps / index.chat
 *   side/  -> index.side / index.chat
 *   email/ -> index.outlook / index.chat
 *   sheet/ -> index.excel / index.tsx（基础版，含 OnlyOffice 企业版 focusin 触发）
 *
 * 注意：本文件不要创建 index.<ext>.tsx 后缀变体，否则会被构建后缀劫持、
 * 绕过运行时分发。
 */
const TYPE_COMPONENTS: Record<string, React.ComponentType> = {
    doc: DocSelectText,
    slide: SlideSelectText,
    side: SideSelectText,
    email: EmailSelectText,
    sheet: SheetCheckContext,
};

/**
 * 聊天页（chat-list）挂载策略：
 *   doc / slide / side / email -> 该类型的选区上下文组件
 *   sheet                      -> CheckContext
 *   其它（chat 等）            -> null
 */
export default function DocumentContext() {
    const { docType } = useChatState();
    console.log('DocumentContext docType', docType);
    const Component = TYPE_COMPONENTS[docType];
    return Component ? <Component /> : null;
}

/**
 * 渲染页（chat-render）挂载策略：
 *   sheet -> CheckContext；chat -> InputContext；其余 -> null
 */
export function RenderContext() {
    const { docType } = useChatState();
    if (docType === 'sheet') {
        return <SheetCheckContext />;
    }
    if (docType === 'chat') {
        return <InputContext />;
    }
    return null;
}