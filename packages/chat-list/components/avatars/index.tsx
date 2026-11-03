import { cn } from 'chat-list/lib/utils';
import { isValidIconComponent } from 'chat-list/utils/icon-component';
import React from 'react';

interface IAvatarProps {
    /**
     *the icon is emoji,image,lucide-react icon,react node
     */
    icon: any;
    name?: string;
    alt?: string;
    className?: string;
    nameClassName?: string;
    height?: number;
    width?: number;
    style?: React.CSSProperties;
    /** Message sender row: 12px icon + 11px label (muted). */
    size?: 'default' | 'compact';
}

export default function Avatar(props: IAvatarProps) {
    const { name, className, nameClassName, icon, width, height, style = {}, size = 'default' } = props;
    const compact = size === 'compact';
    const iconPx = width ?? height ?? (compact ? 12 : 20);
    const iconStyle = {
        height: iconPx,
        width: iconPx,
        ...style
    };
    const iconClassName = cn(
        compact && 'shrink-0 opacity-70 text-muted-foreground',
        className,
    );
    let avatar;

    if (typeof icon === 'string') {
        avatar = <span className={cn(`flex flex-row items-center justify-center`, iconClassName)} style={{
            fontSize: iconStyle.width,
            ...iconStyle
        }}>{icon}</span>;
    }

    // if icon is image link or data:image or ext is png/jpeg/jpg
    if (typeof icon === 'string' && (icon.startsWith('http') || icon.startsWith('data:image') || icon.match(/\.(png|jpeg|jpg)$/i))) {
        avatar = <img src={icon} alt={props.alt} className={cn(iconClassName)} style={iconStyle} />;
    }

    if (React.isValidElement(icon)) {
        avatar = <div className={iconClassName} style={iconStyle}>{icon}</div>;
    } else if (typeof icon === 'function') {
        const Icon = icon;
        avatar = (
            <Icon className={iconClassName} height={iconPx} width={iconPx} style={iconStyle} />
        );
    } else if (typeof icon === 'object' && isValidIconComponent(icon)) {
        const Icon = icon as React.ComponentType<{ className?: string; height?: number; width?: number; style?: React.CSSProperties }>;
        avatar = <Icon className={iconClassName} height={iconPx} width={iconPx} style={props.style} />;
    }

    if (!name) {
        return avatar;
    }

    return (
        <div
            className={cn(
                'flex flex-row items-center gap-1 min-w-0',
                compact ? 'text-[11px] leading-tight text-muted-foreground' : 'text-sm',
                className,
            )}
        >
            {avatar}
            <span className={cn('truncate whitespace-nowrap', compact ? 'font-medium text-foreground/80' : undefined, nameClassName)}>
                {name}
            </span>
        </div>
    );
}
