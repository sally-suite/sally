
import { AlignLeft, AlignCenter, AlignRight } from 'lucide-react'
import React, { useState } from 'react'
import { useTranslation } from 'react-i18next';
import { Button } from "chat-list/components/ui/button"
import { Label } from "chat-list/components/ui/label"
import { WordApiService } from "./lib/api-service";
import { ImageElementStyle } from './lib/types';

export default function ImageStyle() {
    const { t } = useTranslation(['format']);
    const [isApplying, setIsApplying] = useState(false)
    const [alignment, setAlignment] = useState<ImageElementStyle['alignment']>('center')

    const alignmentOptions = [
        { id: "left", icon: AlignLeft, label: t('alignLeft') },
        { id: "center", icon: AlignCenter, label: t('alignCenter') },
        { id: "right", icon: AlignRight, label: t('alignRight') },
    ]

    const applyStyles = async () => {
        setIsApplying(true)
        await WordApiService.applyImageStyle({
            alignment
        })
        setIsApplying(false)
    }

    return (
        <div className="mb-6">
            <div className="space-y-3">
                <Label className="text-sm font-medium">{t('alignment')}</Label>
                <div className="flex gap-2">
                    {alignmentOptions.map((option) => {
                        const IconComponent = option.icon
                        return (
                            <button
                                key={option.id}
                                onClick={() => {
                                    setAlignment(option.id)
                                }}
                                className={`flex-1 flex flex-col items-center gap-2 p-3 rounded-lg border transition-colors ${alignment === option.id
                                    ? "border-primary bg-primary/5 text-primary"
                                    : "border-gray-200 hover:border-gray-300"
                                    }`}
                            >
                                <IconComponent className="h-5 w-5" />
                                <span className="text-xs">{option.label}</span>
                            </button>
                        )
                    })}
                </div>
                <div className="mt-3 flex justify-between">
                    <Button size="sm" onClick={applyStyles} disabled={isApplying}>
                        {isApplying ? t('applying') : t('applyStyle')}
                    </Button>
                </div>
            </div>
        </div>
    )
}
