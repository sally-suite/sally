import React, { useState } from 'react';
import { Lightbulb, X } from 'lucide-react';

/**
 * Reusable dismissible tip row with a close button.
 * Dismissal state is persisted in localStorage under `storageKey`.
 */
export default function TipRow({ text, storageKey }: { text: string; storageKey: string }) {
    const [visible, setVisible] = useState(() => {
        try {
            return localStorage.getItem(storageKey) !== '1';
        } catch {
            return true;
        }
    });

    if (!visible) {
        return null;
    }

    const onClose = () => {
        setVisible(false);
        try {
            localStorage.setItem(storageKey, '1');
        } catch { /* ignore */ }
    };

    return (
        <div className='mt-2 flex items-start text-xs text-slate-400 dark:text-muted-foreground'>
            <Lightbulb height={12} width={12} className='mr-1 mt-0.5 shrink-0' />
            <span>{text}</span>
            <X
                height={12}
                width={12}
                className='ml-auto shrink-0 cursor-pointer hover:text-gray-600 dark:hover:text-gray-300'
                onClick={onClose}
            />
        </div>
    );
}
