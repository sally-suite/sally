/* eslint-disable react/prop-types */
"use client";

// Mobile-only build: same Popover API via Radix Dialog as bottom sheet (Popover uses floating-ui inline styles).

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";

import { cn } from "chat-list/lib/utils";
import { acquireBackClose } from "chat-list/utils/back-close";

const Popover = DialogPrimitive.Root;

const PopoverTrigger = DialogPrimitive.Trigger;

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
    // 关闭走隐藏的 Close 按钮，与遮罩/关闭按钮同一条 onOpenChange 状态流
    return <DialogPrimitive.Close ref={closeRef} className="hidden" aria-hidden tabIndex={-1} />;
}

type MobilePopoverContentProps = React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    /** Desktop-only; accepted for API parity. */
    align?: "start" | "center" | "end";
    /** Desktop-only; accepted for API parity. */
    sideOffset?: number;
    /** Desktop-only; stripped so it is not passed to the DOM. */
    collisionPadding?: number;
    /** Desktop-only; accepted for API parity. */
    avoidCollisions?: boolean;
    /** Desktop-only; accepted for API parity. */
    side?: "top" | "right" | "bottom" | "left";
};

const PopoverContent = React.forwardRef<
    React.ElementRef<typeof DialogPrimitive.Content>,
    MobilePopoverContentProps
>(({ className, align, sideOffset, collisionPadding, avoidCollisions, side, children, style, ...props }, ref) => {
    return (
    <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="mc-dialog-overlay fixed inset-0 z-40 !bg-black/40" />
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
                "mc-mobile-sheet z-50 max-h-[85dvh] overflow-y-auto border-t bg-popover p-4 text-popover-foreground shadow-xl outline-none",
                "!rounded-t-2xl !rounded-b-none pb-[calc(1rem+env(safe-area-inset-bottom))]",
                className
            )}
            {...props}
        >
            <DialogPrimitive.Title className="sr-only">Options</DialogPrimitive.Title>
            <BackCloseOnMount />
            {children}
        </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
    );
});
PopoverContent.displayName = "PopoverContent";

export { Popover, PopoverTrigger, PopoverContent };
