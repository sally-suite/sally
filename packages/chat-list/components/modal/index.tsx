import React from 'react';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "chat-list/components/ui/dialog";
import Button from '../button';
import { cn } from 'chat-list/lib/utils';

interface IModalProps {
    open?: boolean;
    title: string | React.ReactNode;
    description?: string;
    showClose?: boolean;
    hideHeaderClose?: boolean;
    onOpen?: () => void;
    onClose?: () => void;
    onConfirm?: () => void;
    closeText?: string;
    confirmText?: string;
    showConfirm?: boolean;
    children?: React.ReactNode;
    trigger?: React.ReactNode;
    className?: string;
}

export default function index(props: IModalProps) {
    const { open, title, description, children,
        showClose = true,
        hideHeaderClose = false,
        closeText = 'Close',
        showConfirm = true,
        confirmText = 'Confirm',
        onClose,
        onOpen,
        onConfirm,
        trigger,
        className
    } = props;
    const onOpenChange = (open: boolean) => {
        if (!open) {
            onClose?.();
        } else {
            onOpen?.();
        }
    };
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            {/* <DialogTrigger>{title}</DialogTrigger> */}
            {
                trigger && (
                    <DialogTrigger>{trigger}</DialogTrigger>
                )
            }
            <DialogContent className={cn("p-4 w-11/12 md:w-1/2 rounded-md",className)} hideHeaderClose={hideHeaderClose}>
                {
                    title && (
                        <DialogHeader>
                            <DialogTitle >{title}</DialogTitle>
                            {
                                description && (
                                    <DialogDescription>
                                        {description}
                                    </DialogDescription>
                                )
                            }

                        </DialogHeader>
                    )
                }
                {children}
                <DialogFooter>
                    {
                        showClose && (
                            <DialogClose asChild>
                                <Button type="button" variant='secondary' action='close' className='my-1' >
                                    {closeText}
                                </Button>
                            </DialogClose>
                        )
                    }
                    {
                        showConfirm && (
                            <Button type="button" action='confirm' onClick={onConfirm} className='my-1'>
                                {confirmText}
                            </Button>
                        )
                    }
                </DialogFooter>
            </DialogContent>
        </Dialog>

    );
}
