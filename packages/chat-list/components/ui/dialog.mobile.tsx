/* eslint-disable react/prop-types */
"use client";

// Mobile-only (.mobile.tsx resolves first): same exports as dialog.tsx; centered card → bottom sheet.
// Do not import './dialog' here (resolves to self). Use ! on layout classes so caller twMerge cannot drop them.

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";

import { cn } from "chat-list/lib/utils";
import { acquireBackClose } from "chat-list/utils/back-close";

const Dialog = DialogPrimitive.Root;

const DialogTrigger = DialogPrimitive.Trigger;

const DialogPortal = DialogPrimitive.Portal;

const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
    React.ElementRef<typeof DialogPrimitive.Overlay>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
    <DialogPrimitive.Overlay
        ref={ref}
        className={cn(
            "mc-dialog-overlay fixed inset-0 z-50 !bg-black/45 backdrop-blur-[2px]",
            className
        )}
        {...props}
    />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

/**
 * 「系统返回关闭」注册器：必须作为 DialogPrimitive.Content 的**子组件**渲染。
 * Portal 的 Presence 在 open=false 时连子组件一起卸载，因此其 effect 只在
 * 弹层真正打开时执行（Content 组件本身始终挂在消费方 JSX 里，不能在它身上
 * 注册，否则页面加载时就会堆积大量僵尸注册，见 utils/back-close.ts）。
 */
function BackCloseOnMount() {
    const closeRef = React.useRef<HTMLButtonElement>(null);
    React.useEffect(() => {
        return acquireBackClose(() => closeRef.current?.click());
    }, []);
    // 关闭走隐藏的 Close 按钮，与关闭按钮/消费方 onOpenChange 同一条状态流
    return <DialogPrimitive.Close ref={closeRef} className="hidden" aria-hidden tabIndex={-1} />;
}

const DialogContent = React.forwardRef<
    React.ElementRef<typeof DialogPrimitive.Content>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
        hideHeaderClose?: boolean;
    }
>(({ hideHeaderClose, className, children, style, ...props }, ref) => {
    return (
    <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
            ref={ref}
            style={{
                position: "fixed",
                inset: "auto 0px 0px 0px",
                width: "100%",
                maxWidth: "100%",
                ...style,
            }}
            className={cn(
                "mc-mobile-sheet z-50 flex max-h-[88dvh] w-full flex-col gap-3 overflow-y-auto border-t bg-background p-4 shadow-lg",
                "!rounded-t-2xl !rounded-b-none pb-[calc(1rem+env(safe-area-inset-bottom))]",
                className
            )}
            {...props}
        >
            <div aria-hidden className="mx-auto h-1 w-10 shrink-0 rounded-full bg-muted-foreground/30" />
            <BackCloseOnMount />
            {children}
            {!hideHeaderClose && (
                <DialogPrimitive.Close className="absolute right-3 top-3 rounded-sm p-1 opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none">
                    <X className="h-4 w-4" />
                    <span className="sr-only">Close</span>
                </DialogPrimitive.Close>
            )}
        </DialogPrimitive.Content>
    </DialogPortal>
    );
});
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = ({
    className,
    ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
    <div
        className={cn(
            "flex flex-col space-y-1.5 text-center",
            className
        )}
        {...props}
    />
);
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({
    className,
    ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
    <div
        className={cn(
            "flex flex-col-reverse gap-2",
            className
        )}
        {...props}
    />
);
DialogFooter.displayName = "DialogFooter";

const DialogTitle = React.forwardRef<
    React.ElementRef<typeof DialogPrimitive.Title>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
    <DialogPrimitive.Title
        ref={ref}
        className={cn(
            "text-lg font-semibold leading-none tracking-tight",
            className
        )}
        {...props}
    />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
    React.ElementRef<typeof DialogPrimitive.Description>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
    <DialogPrimitive.Description
        ref={ref}
        className={cn("text-sm text-muted-foreground", className)}
        {...props}
    />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
    Dialog,
    DialogPortal,
    DialogOverlay,
    DialogClose,
    DialogTrigger,
    DialogContent,
    DialogHeader,
    DialogFooter,
    DialogTitle,
    DialogDescription,
};