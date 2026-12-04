/* eslint-disable react/prop-types */
"use client";

// Mobile-only build: same Popover API via Radix Dialog as bottom sheet (Popover uses floating-ui inline styles).

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";

import { cn } from "chat-list/lib/utils";

const Popover = DialogPrimitive.Root;

const PopoverTrigger = DialogPrimitive.Trigger;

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
>(({ className, align, sideOffset, collisionPadding, avoidCollisions, side, children, style, ...props }, ref) => (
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
            {children}
        </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
));
PopoverContent.displayName = "PopoverContent";

export { Popover, PopoverTrigger, PopoverContent };