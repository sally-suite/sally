import React from 'react';
import docApi from '@api/doc';

export default function Link(props: any = {}) {
    const { href, children, ...rest } = props;

    // Decode href because characters like '§' might be URL-encoded (e.g., %C2%A7)
    const decodedHref = href ? decodeURIComponent(href) : '';
    const isAnchor = decodedHref.startsWith('§');

    if (isAnchor) {
        const onClick = (e: React.MouseEvent) => {
            e.preventDefault();
            docApi.executeCommands([{ action: 'focus', anchor: decodedHref }]);
        };
        return (
            <a
                href={`#${decodedHref}`}
                onClick={onClick}
                className="text-primary hover:underline cursor-pointer font-medium"
                {...rest}
            >
                {children}
            </a>
        );
    }

    return (
        <a target='_blank' {...props} />
    );
}
