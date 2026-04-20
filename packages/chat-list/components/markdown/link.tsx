import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import docApi from '@api/doc';
import useChatState from 'chat-list/hook/useChatState';

export default function Link(props: any = {}) {
    const { href, children, ...rest } = props;
    const { setDataContext } = useChatState();

    const decodedHref = href ? decodeURIComponent(href) : '';
    const isAnchor = decodedHref.startsWith('§');
    const baseClass =
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-sm " +
        "text-primary font-medium cursor-pointer transition-all";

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
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={baseClass}
            {...rest}
        >
            <span>{children}</span>
            <ArrowUpRight size={14} className="opacity-70" />
        </a>
    );
}