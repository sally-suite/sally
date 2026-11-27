import React from 'react';
import { cn } from 'chat-list/lib/utils';
import '@filumo/dom/styles.css';
import './preview-toolbar-chrome.css';

type IconComponent = React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;

export function PreviewToolbarBar({
    children,
    className,
}: {
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <div
            className={cn('sally-preview-toolbar-host filumo-toolbar', className)}
            role="toolbar"
        >
            {children}
        </div>
    );
}

export function PreviewToolbarSeparator() {
    return <span className="sally-preview-toolbar-separator" aria-hidden />;
}

export interface PreviewToolbarIconButtonProps
    extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
    icon: IconComponent;
    label: string;
    active?: boolean;
    /** 保留编辑器焦点（TipTap / CodeMirror） */
    preserveFocus?: boolean;
    children?: React.ReactNode;
}

/** 保存态等自定义图标内容 */
export function PreviewToolbarIconSlot({
    label,
    active,
    disabled,
    preserveFocus = true,
    className,
    onMouseDown,
    children,
    ...rest
}: Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
    label: string;
    active?: boolean;
    preserveFocus?: boolean;
    children: React.ReactNode;
}) {
    return (
        <button
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={active ? true : undefined}
            disabled={disabled}
            className={cn('filumo-icon-button relative shrink-0', className)}
            onMouseDown={(e) => {
                if (preserveFocus) e.preventDefault();
                onMouseDown?.(e);
            }}
            {...rest}
        >
            <span className="filumo-custom-icon inline-flex items-center justify-center">{children}</span>
        </button>
    );
}

export function PreviewToolbarIconButton({
    icon: Icon,
    label,
    active,
    disabled,
    preserveFocus = true,
    className,
    onMouseDown,
    children,
    ...rest
}: PreviewToolbarIconButtonProps) {
    return (
        <button
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={active ? true : undefined}
            disabled={disabled}
            className={cn('filumo-icon-button shrink-0', className)}
            onMouseDown={(e) => {
                if (preserveFocus) e.preventDefault();
                onMouseDown?.(e);
            }}
            {...rest}
        >
            <span className="filumo-custom-icon inline-flex items-center justify-center">
                <Icon size={14} strokeWidth={1.8} />
            </span>
            {children}
        </button>
    );
}

/** Radix DropdownMenuTrigger asChild：须 forwardRef */
export const PreviewToolbarMenuButton = React.forwardRef<
    HTMLButtonElement,
    React.ComponentPropsWithoutRef<'button'> & {
        icon: IconComponent;
        label: string;
        active?: boolean;
        preserveFocus?: boolean;
    }
>(function PreviewToolbarMenuButton(
    { icon: Icon, label, active, preserveFocus = true, className, children, onMouseDown, ...rest },
    ref,
) {
    return (
        <button
            type="button"
            ref={ref}
            title={label}
            aria-label={label}
            aria-pressed={active ? true : undefined}
            className={cn('filumo-icon-button sally-toolbar-menu-trigger', className)}
            onMouseDown={(e) => {
                if (preserveFocus) e.preventDefault();
                onMouseDown?.(e);
            }}
            {...rest}
        >
            <span className="filumo-custom-icon inline-flex items-center justify-center">
                <Icon size={14} strokeWidth={1.8} />
            </span>
            {children}
        </button>
    );
});