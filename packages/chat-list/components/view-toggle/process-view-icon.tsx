import React from 'react';
import { Layers } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from 'chat-list/lib/utils';

type ProcessViewIconProps = {
  enabled: boolean;
  onToggle: () => void;
};

/** Toggle task folding (thinking + tools) in the message list. */
export function ProcessViewIcon({ enabled, onToggle }: ProcessViewIconProps) {
  const { t } = useTranslation('base');
  return (
    <button
      type="button"
      title={enabled ? t('chat.viewToggle.processOn') : t('chat.viewToggle.processOff')}
      className={cn(
        'p-1 rounded-md transition-colors',
        enabled
          ? 'text-gray-800 dark:text-foreground bg-gray-100 dark:bg-secondary'
          : 'text-gray-400 hover:text-gray-600 dark:hover:text-foreground',
      )}
      onClick={onToggle}
    >
      <Layers size={18} />
    </button>
  );
}