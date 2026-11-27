import React from 'react';
import { Check, Copy, FileOutput } from 'lucide-react';
import IconButton from 'chat-list/components/icon-button';
import { useTranslation } from 'react-i18next';
import { useCodeActions } from '../hooks';

interface BaseToolbarProps {
    script: string;
    language: string;
    compact?: boolean;
    extraActions?: React.ReactNode;
}

/**
 * Base toolbar component with common actions (copy, insert)
 * Can be used in compact mode (top bar) or full mode (bottom toolbar)
 */
export const BaseToolbar: React.FC<BaseToolbarProps> = ({
    script,
    language,
    compact = false,
    extraActions,
}) => {
    const { copyOk, handleCopy, handleInsert, docType } = useCodeActions(script, language);
    const { t } = useTranslation();

    if (compact) {
        // Compact mode - for top bar (small icons, no text)
        return (
            <div className='flex flex-row'>
                {extraActions}
                <IconButton
                    onClick={handleCopy}
                    className='h-5 w-5 ml-1 bg-transparent hover:bg-transparent text-[#1f2937] dark:text-foreground'
                    icon={copyOk ? Check : Copy}
                />
                {docType !== 'chat' && (
                    <IconButton
                        onClick={handleInsert}
                        className='h-5 w-5 ml-1 bg-transparent hover:bg-transparent text-[#1f2937] dark:text-foreground'
                        icon={FileOutput}
                    />
                )}
            </div>
        );
    }

    // Full mode - for bottom toolbar (with text labels)
    return (
        <div className='flex flex-row'>
            {extraActions}
            <IconButton
                onClick={handleCopy}
                className='w-auto px-1 py-3 mr-1'
                icon={copyOk ? Check : Copy}
            >
                {t('common.copy')}
            </IconButton>
            {docType !== 'chat' && (
                <IconButton
                    onClick={handleInsert}
                    className='w-auto mr-1 px-1 py-3'
                    icon={FileOutput}
                >
                    {t('common.insert')}
                </IconButton>
            )}
        </div>
    );
};
