import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from "chat-list/components/ui/button"
import { Label } from "chat-list/components/ui/label"
import { WordApiService } from "./lib/api-service"
import { TableStyleSelector } from "chat-list/components/word-style-config/TableSelector"
import { TABLE_PRESETS } from "chat-list/types/table-styles"
import { toast } from "chat-list/components/ui/use-toast"

export default function TableStyle() {
    const { t } = useTranslation(['format']);
    const [isApplying, setIsApplying] = useState(false)
    const [selectedStyle, setSelectedStyle] = useState('THREE_LINE')

    const applyStyles = async () => {
        setIsApplying(true)
        try {
            await WordApiService.applyTableStyle(selectedStyle)
            toast({
                title: t('tableStyleApplied'),
                description: `${t('tableStyle')} - ${selectedStyle}`,
            })
        } catch (error) {
            console.error("Failed to apply table style:", error)
            toast({
                title: t('applyFailed'),
                description: t('applyFailedDesc'),
                variant: "destructive",
            })
        } finally {
            setIsApplying(false)
        }
    }

    return (
        <div className="p-3 space-y-4">
            <div>
                <Label className="text-sm font-medium mb-3 block">{t('tableStyle')}</Label>
                <p className="text-xs text-gray-500 mb-3">{t('tableStyleTip')}</p>
                <TableStyleSelector
                    value={selectedStyle}
                    onChange={(key: string) => setSelectedStyle(key)}
                    presets={TABLE_PRESETS}
                />
            </div>
            <div className="sticky bottom-0 -mx-3 -mb-3 mt-3 flex justify-between border-t bg-background p-3">
                <Button size="sm" onClick={applyStyles} disabled={isApplying} className="w-full">
                    {isApplying ? t('applying') : t('applyStyle')}
                </Button>
            </div>
        </div>
    )
}
