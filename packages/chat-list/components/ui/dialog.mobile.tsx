/* eslint-disable react/prop-types */
"use client";

// 移动端变体：仅 mobile 构建命中（webpack resolve.extensions 中 .mobile.tsx 优先）。
// 与桌面版 dialog.tsx 保持同名同导出；形态差异为居中卡片 → 底部 Sheet。
// 注意：不能反向 import './dialog'（会被扩展名解析回自身）；结构类必须加 ! 前缀
// 防止调用方 className 覆盖（twMerge 后者胜出）。

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";

import { cn } from "chat-list/lib/utils";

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
            // 复用桌面版 mc-dialog-overlay 动画（mc- 前缀独立 keyframes，避开 @univerjs 覆盖全局 enter/exit 的问题）
            "mc-dialog-overlay fixed inset-0 z-40 !bg-black/45 backdrop-blur-[2px]",
            className
        )}
        {...props}
    />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

const DialogContent = React.forwardRef<
    React.ElementRef<typeof DialogPrimitive.Content>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
        hideHeaderClose?: boolean;
    }
>(({ hideHeaderClose, className, children, style, ...props }, ref) => (
    <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
            ref={ref}
            // 定位与宽度必须用内联 style：调用方 className 若带 position 类（relative 等）会经
            // twMerge 覆盖掉 cn 里的 fixed（症状：只显示遮罩）；若带宽度类（Modal 的 w-11/12、
            // md:w-1/2、max-w-*），与 inset 的 left+right 过度约束时 CSS 按 LTR 忽略 right，
            // 盒子贴左缘、右侧留白。底部面板恒定全宽，宽度一律内联。
            style={{
                position: "fixed",
                inset: "auto 0px 0px 0px",
                width: "100%",
                maxWidth: "100%",
                ...style,
            }}
            className={cn(
                "mc-mobile-sheet z-40 flex max-h-[88dvh] w-full flex-col gap-3 overflow-y-auto border-t bg-background p-4 shadow-lg",
                "!rounded-t-2xl !rounded-b-none pb-[calc(1rem+env(safe-area-inset-bottom))]",
                className
            )}
            {...props}
        >
            {/* 拖拽把手：纯视觉，标示可关闭的底部面板 */}
            <div aria-hidden className="mx-auto h-1 w-10 shrink-0 rounded-full bg-muted-foreground/30" />
            {children}
            {!hideHeaderClose && (
                <DialogPrimitive.Close className="absolute right-3 top-3 rounded-sm p-1 opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none">
                    <X className="h-4 w-4" />
                    <span className="sr-only">Close</span>
                </DialogPrimitive.Close>
            )}
        </DialogPrimitive.Content>
    </DialogPortal>
));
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
