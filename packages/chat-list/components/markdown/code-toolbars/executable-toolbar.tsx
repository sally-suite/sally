import React from 'react';
import { Edit, Play } from 'lucide-react';
import IconButton from 'chat-list/components/icon-button';
import { useTranslation } from 'react-i18next';
import { useCodeActions } from '../hooks';
import { cn } from 'chat-list/lib/utils';

interface ExecutableToolbarProps {
    script: string;
    language: string;
    status: string;
    docType: string;
    compact?: boolean;
}

/**
 * Toolbar for executable code (JavaScript/Python)
 * Provides Run and Edit buttons
 */
export const ExecutableToolbar: React.FC<ExecutableToolbarProps> = ({
    script,
    language,
    status,
    docType,
    compact = false,
}) => {
    const { running, handleRun, handleEdit } = useCodeActions(script, language);
    const { t } = useTranslation();

    if (compact) {
        // Compact mode - for top bar
        return (
            <>
                <IconButton
                    disabled={status === 'processing'}
                    loading={running}
                    onClick={handleRun}
                    className={cn(
                        'h-5 w-5 bg-transparent hover:bg-transparent text-[#1f2937] dark:text-foreground text-[10px]',
                        running ? 'w-auto px-1' : ''
                    )}
                    icon={Play}
                >
                    {running && t('common.running')}
                </IconButton>
                <IconButton
                    onClick={handleEdit}
                    className='h-5 w-5 ml-1 bg-transparent hover:bg-transparent text-[#1f2937] dark:text-foreground'
                    icon={Edit}
                />
            </>
        );
    }

    // Full mode - for bottom toolbar
    if (docType === 'side') {
        return null; // Don't show in sidebar
    }

    return (
        <>
            <IconButton
                disabled={status === 'processing'}
                loading={running}
                onClick={handleRun}
                className='w-auto px-1 py-3 mr-1'
                icon={Play}
            >
                {running ? t('common.running') : t('common.run')}
            </IconButton>
            <IconButton
                onClick={handleEdit}
                className='w-auto mr-1 px-1 py-3'
                icon={Edit}
            >
                {t('common.edit')}
            </IconButton>
        </>
    );
};
