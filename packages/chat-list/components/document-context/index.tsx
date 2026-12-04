import React from 'react';
import useChatState from 'chat-list/hook/useChatState';
import InputContext from 'chat-list/components/input-context';
import DocSelectText from './doc';
import SlideSelectText from './slide';
import SideSelectText from './side';
import EmailSelectText from './email';
import SheetCheckContext from './sheet';

/** Routes context UI above composer by docType (do not add index.<ext>.tsx variants here). */
const TYPE_COMPONENTS: Record<string, React.ComponentType> = {
    doc: DocSelectText,
    slide: SlideSelectText,
    side: SideSelectText,
    email: EmailSelectText,
    sheet: SheetCheckContext,
};

/** chat-list: mount per-docType selection context; sheet uses CheckContext. */
export default function DocumentContext() {
    const { docType } = useChatState();
    const Component = TYPE_COMPONENTS[docType];
    return Component ? <Component /> : null;
}

/** chat-render: sheet CheckContext, chat InputContext, else null. */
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