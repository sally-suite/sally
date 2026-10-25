import { cn } from 'chat-list/lib/utils';
import { containsEmoji } from 'chat-list/utils';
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

    // if icon is lucide-react icon , lucide-react icon is object with displayName
    if (typeof icon === 'object' && icon.displayName) {
        const Icon = icon;
        avatar = <Icon className={iconClassName} height={iconPx} width={iconPx} style={props.style} />;
    }

    // if icon is react node
    if (typeof icon === 'object' && icon.type) {
        avatar = <div className={iconClassName} style={iconStyle}>{icon}</div>;
    }

    // if icon is react hook function or a react class
    if (typeof icon === 'function') {
        const Icon = icon;
        avatar = (
            <Icon className={iconClassName} height={iconPx} width={iconPx} style={iconStyle} />
        );
    }

    if (!name) {
        return avatar;
    }

    return (
        <div
            className={cn(
                'flex flex-row items-center gap-1',
                compact ? 'text-[11px] leading-tight text-muted-foreground' : 'text-sm',
                className,
            )}
        >
            {avatar}
            <span className={cn(compact ? 'font-medium text-foreground/80' : undefined, nameClassName)}>
                {name}
            </span>
        </div>
    );
}
