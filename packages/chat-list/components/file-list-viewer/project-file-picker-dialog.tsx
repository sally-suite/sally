import React from 'react';
import { Dialog, DialogContent } from 'chat-list/components/ui/dialog';
import ProjectContentPicker from 'chat-list/components/file-list-viewer/project-content-picker';
import { useDeskBrowserOverlaySuppression } from 'chat-list/hook/useDeskBrowserOverlaySuppression';

interface ProjectFilePickerDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Pick mode: report selected paths instead of adding files to chat context */
    onPick?: (paths: string[]) => void;
    /** Pick mode only: restrict the list to image files */
    imageOnly?: boolean;
    /** Pick mode only: confirm button label */
    confirmLabel?: string;
}

/**
 * Dialog shell around ProjectContentPicker (Files + installed source tabs).
 * Default (no onPick): selecting files adds them to chat context.
 * With onPick: pick mode — Files only; selection is reported back instead.
 */
export default function ProjectFilePickerDialog({
    open,
    onOpenChange,
    onPick,
    imageOnly,
    confirmLabel,
}: ProjectFilePickerDialogProps) {
    useDeskBrowserOverlaySuppression(open);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                hideHeaderClose={true}
                // Taller on narrow viewports (bottom sheet); default height on sm+
                className={'flex h-[min(88dvh,720px)] w-[min(92vw,42rem)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:h-[min(72vh,640px)]'}
            >
                <div className="flex min-h-0 flex-1 flex-col">
                    {open && (
                        <ProjectContentPicker
                            hideHeader
                            hideUpload
                            closeOnAdd
                            className="min-h-0 flex-1"
                            onClose={() => onOpenChange(false)}
                            onPickFiles={onPick}
                            imageOnly={imageOnly}
                            confirmLabel={confirmLabel}
                        />
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
