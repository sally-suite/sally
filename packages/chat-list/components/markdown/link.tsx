import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import docApi from '@api/doc';

export default function Link(props: any = {}) {
    const { href, children, ...rest } = props;

    const decodedHref = href ? decodeURIComponent(href) : '';
    const isAnchor = decodedHref.startsWith('§');
    const baseClass =
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-sm " +
        "text-primary font-medium cursor-pointer transition-all";

    if (isAnchor) {
        const onClick = (e: React.MouseEvent) => {
            e.preventDefault();
            docApi.executeCommands([{ action: 'focus', anchor: decodedHref }]);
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