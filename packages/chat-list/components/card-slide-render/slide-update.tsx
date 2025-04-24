import React, { useEffect, useState } from 'react'
import { Input } from '../ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { List, Grid3X3, LineChart, Trash2 } from 'lucide-react';
import Button from '../button';
import { Textarea } from '../ui/textarea';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "../ui/dialog";
import { Outline } from 'chat-list/types/api/slide';
import { useTranslation } from 'react-i18next';
import Modal from 'chat-list/components/modal'

interface SlideUpdateProps {
    item: Outline;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onConfirm: (value: Outline) => void;
}

export default function SlideUpdate({ item, open, onOpenChange, onConfirm }: SlideUpdateProps) {
    const [isSaving, setIsSaving] = useState(false);
    const [slide, setSlide] = useState<Outline>(item);
    const { t } = useTranslation(['base']);
    const handleSave = async () => {
        try {
            setIsSaving(true);
            await onConfirm(slide);
            // Here you would typically save the changes
            // await new Promise(resolve => setTimeout(resolve, 500)); // Simulate API call
            onOpenChange(false);
        } finally {
            setIsSaving(false);
        }
    };

    const updateItem = (field: keyof Outline, value: string) => {
        setSlide((prev) => ({
            ...prev,
            [field]: value,
        }));
    };

    const updateType = (type: any) => {
        setSlide((prev) => ({
            ...prev,
            type: type,
        }));
    };

    useEffect(() => {
        if (!open)
            return;
        setSlide(item);
    }, [item]);

    return (
        <Modal
            closeText={t('common.cancel')}
            title={t('common.regenerate')}
            confirmText={t('common.confirm')}
            onConfirm={handleSave}
            open={open}
            onClose={() => onOpenChange(false)}
        >

            <div className="flex flex-col space-y-2 w-full">
                <div className="flex flex-row space-x-2 items-center">
                    <Input
                        value={slide.title}
                        onChange={(e) => updateItem('title', e.target.value)}
                        className="flex-grow"
                        placeholder="Title"
                        aria-label="Slide title"
                    />
                    <div>
                        <Select
                            aria-label="Slide type"
                            value={slide.type}
                            onValueChange={(value: string) => {
                                updateType(value);
                            }}>
                            <SelectTrigger>
                                <SelectValue>
                                    <div className="flex flex-row space-x-1 items-center">
                                        {slide.type === 'list' && <List className="h-4 w-4" />}
                                        {slide.type === 'table' && <Grid3X3 className="h-4 w-4" />}
                                        {slide.type === 'chart' && <LineChart className="h-4 w-4" />}
                                        <span className="capitalize">{slide.type}</span>
                                    </div>
                                </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem
                                    hideIndicator={true}
                                    value="list">
                                    <div
                                        className='flex flex-row space-x-1 px-2'
                                    >
                                        <List className="h-4 w-4" />
                                        <span>List</span>
                                    </div>
                                </SelectItem>
                                <SelectItem
                                    hideIndicator={true}
                                    className='flex flex-row space-x-1'
                                    value="table">
                                    <div
                                        className='flex flex-row space-x-1 px-2'
                                    >
                                        <Grid3X3 className="h-4 w-4" />
                                        <span>Table</span>
                                    </div>
                                </SelectItem>
                                <SelectItem
                                    hideIndicator={true}
                                    className='flex flex-row space-x-1'
                                    value="chart">
                                    <div
                                        className='flex flex-row space-x-1 px-2'
                                    >
                                        <LineChart className="h-4 w-4" />
                                        <span>Chart</span>
                                    </div>
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </div>
                <div className="mt-2">
                    <Textarea
                        value={slide.description}
                        onChange={(e) => updateItem('description', e.target.value)}
                        placeholder="Description"
                        className="min-h-[200px]"
                        aria-label="Slide content"
                    />
                </div>
            </div>
        </Modal>
        // <Dialog open={open} onOpenChange={onOpenChange}>
        //     <DialogContent className="sm:max-w-[600px] p-4 w-11/12 rounded-md">
        //         <DialogHeader>
        //             <DialogTitle>{t('common.regenerate')}</DialogTitle>
        //         </DialogHeader>


        //         <DialogFooter className="mt-4">
        //             <Button
        //                 variant="outline"
        //                 onClick={() => onOpenChange(false)}
        //                 disabled={isSaving}
        //             >
        //                 {t('common.cancel')}
        //             </Button>
        //             <Button
        //                 onClick={handleSave}
        //                 disabled={isSaving}
        //             >
        //                 {t('common.confirm')}
        //             </Button>
        //         </DialogFooter>
        //     </DialogContent>
        // </Dialog>
    )
}
