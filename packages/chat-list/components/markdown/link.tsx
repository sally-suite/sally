import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import docApi from '@api/doc';
import sheetApi from '@api/sheet';
import useChatState from 'chat-list/hook/useChatState';
import { openUrl } from 'chat-list/utils';

export default function Link(props: any = {}) {
    const { href, children, ...rest } = props;
    const { setDataContext, docType } = useChatState();

    let decodedHref = '';
    try {
        decodedHref = href ? decodeURIComponent(href) : '';
    } catch (e) {
        decodedHref = href || '';
    }
    const isAnchor = decodedHref.startsWith('§');
    const isCellRef = decodedHref.startsWith('!');
    const baseClass =
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-sm " +
        "text-primary font-medium cursor-pointer transition-all";
    const openInNewWindow = (e: Event) => {
        e.preventDefault();
        openUrl(decodedHref)
    }
    if (isAnchor || isCellRef) {
        const onClick = async (e: React.MouseEvent) => {
            e.preventDefault();
            if (isAnchor) {
                await docApi.executeCommands([{ action: 'focus', anchor: decodedHref }]);
            } else if (isCellRef) {
                const cellAddr = decodedHref.substring(1);
                if (cellAddr.includes('!')) {
                    const [sheetName, range] = cellAddr.split('!');
                    await sheetApi.activeSheet(sheetName, range);
                } else {
                    const info = await sheetApi.getSheetInfo();
                    await sheetApi.activeSheet(info.current, cellAddr);
                }
            }
            setDataContext('');
        };

        return (
            <a
                href={isAnchor ? `#${decodedHref}` : undefined}
                onClick={onClick}
                className={baseClass}
                {...rest}
            >
                <span>{children}</span>
                <ArrowUpRight size={14} className="opacity-70" />
            </a>
        );
    }

    return (
        <a
            onClick={openInNewWindow}
            className={baseClass}
            {...rest}
        >
            <span>{children}</span>
            <ArrowUpRight size={14} className="opacity-70" />
        </a>
    );
}