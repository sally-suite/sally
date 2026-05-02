import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import docApi from '@api/doc';
import useChatState from 'chat-list/hook/useChatState';
import { openUrl } from 'chat-list/utils';

export default function Link(props: any = {}) {
    const { href, children, ...rest } = props;
    const { setDataContext } = useChatState();

    let decodedHref = '';
    try {
        decodedHref = href ? decodeURIComponent(href) : '';
    } catch (e) {
        decodedHref = href || '';
    }
    const isAnchor = decodedHref.startsWith('§');
    const baseClass =
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-sm " +
        "text-primary font-medium cursor-pointer transition-all";
    const openInNewWindow = (e: Event) => {
        e.preventDefault();
        openUrl(decodedHref)
    }
    if (isAnchor) {
        const onClick = async (e: React.MouseEvent) => {
            e.preventDefault();
            await docApi.executeCommands([{ action: 'focus', anchor: decodedHref }]);
            setDataContext('');
        };

        return (
            <a
                href={`#${decodedHref}`}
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