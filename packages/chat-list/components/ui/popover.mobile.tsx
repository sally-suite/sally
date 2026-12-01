/* eslint-disable react/prop-types */
"use client";

// 移动端变体：仅 mobile 构建命中。用 Radix Dialog 实现同 API 的底部面板。
// 不能直接改 PopoverContent 样式：Radix Popover 由 floating-ui 写内联 top/left/transform，
// className 无法可靠覆盖；Dialog 根节点最稳，open / onOpenChange / asChild 语义与桌面版一致。
// align / sideOffset 为桌面版透传属性，移动端接收但忽略，保证调用点不改。

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";

import { cn } from "chat-list/lib/utils";

const Popover = DialogPrimitive.Root;

const PopoverTrigger = DialogPrimitive.Trigger;

type MobilePopoverContentProps = React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
    /** 桌面版透传属性，移动端接收但忽略 */
    align?: "start" | "center" | "end";
    /** 桌面版透传属性，移动端接收但忽略 */
    sideOffset?: number;
    /** 桌面版透传属性，移动端接收但忽略（避免透传到 DOM 触发 React 告警） */
    collisionPadding?: number;
    /** 桌面版透传属性，移动端接收但忽略 */
    avoidCollisions?: boolean;
    /** 桌面版透传属性，移动端接收但忽略 */
    side?: "top" | "right" | "bottom" | "left";
};

const PopoverContent = React.forwardRef<
    React.ElementRef<typeof DialogPrimitive.Content>,
    MobilePopoverContentProps
>(({ className, align, sideOffset, collisionPadding, avoidCollisions, side, children, style, ...props }, ref) => (
    <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="mc-dialog-overlay fixed inset-0 z-40 !bg-black/40" />
        <DialogPrimitive.Content
            ref={ref}
            // 定位与宽度必须用内联 style：caller className 会经 twMerge 覆盖 fixed/宽度类，
            // 宽度类与 inset 的 left+right 过度约束时盒子贴左缘、右侧留白（见 15.3 坑说明）。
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
            {/* Dialog 语义要求有无障碍标题；视觉上隐藏 */}
            <DialogPrimitive.Title className="sr-only">Options</DialogPrimitive.Title>
            {children}
        </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
));
PopoverContent.displayName = "PopoverContent";

export { Popover, PopoverTrigger, PopoverContent };
