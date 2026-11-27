import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from 'chat-list/components/ui/button';
import { AlertTriangle } from 'lucide-react';

export interface ICardCliConfirmProps {
  command: string;
  reasonKey?: string;
  onOk?: () => void;
  onCancel?: () => void;
}

export function CardCliConfirm(props: ICardCliConfirmProps) {
  const { t } = useTranslation();
  const { command, reasonKey, onOk = () => void 0, onCancel = () => void 0 } = props;
  const [showOkButton, setShowOkButton] = useState(false);
  const [showCancelButton, setShowCancelButton] = useState(false);

  useEffect(() => {
    const okTimer = setTimeout(() => setShowOkButton(true), 100);
    const cancelTimer = setTimeout(() => setShowCancelButton(true), 200);

    return () => {
      clearTimeout(okTimer);
      clearTimeout(cancelTimer);
    };
  }, []);

  return (
    <div className="flex flex-col p-4 border border-yellow-300 dark:border-yellow-700 rounded-lg bg-yellow-50 dark:bg-yellow-950/30">
      <div className="flex items-center gap-2 mb-3">
        <AlertTriangle className="w-5 h-5 text-yellow-600 dark:text-yellow-400" />
        <span className="font-semibold text-yellow-800 dark:text-yellow-200">
          {t('cli_confirm.title')}
        </span>
      </div>

      {reasonKey && (
        <p className="text-sm text-yellow-700 dark:text-yellow-300 mb-2">
          {t(reasonKey as any)}
        </p>
      )}
      <p className="text-sm text-gray-600 dark:text-muted-foreground mb-3">
        {t('cli_confirm.review_command')}
      </p>

      <pre className="bg-gray-900 text-gray-100 p-3 rounded-md text-sm overflow-x-auto mb-3 font-mono whitespace-pre-wrap break-all">
        {command}
      </pre>

      <div className="flex flex-row justify-end gap-2">
        {showCancelButton && (
          <div className="transform transition-all duration-500 ease-out">
            <Button
              variant="secondary"
              size="sm"
              className="w-auto"
              onClick={onCancel}
            >
              {t('cli_confirm.cancel')}
            </Button>
          </div>
        )}
        {showOkButton && (
          <div className="transform transition-all duration-500 ease-out">
            <Button
              variant="default"
              size="sm"
              className="w-auto bg-yellow-600 hover:bg-yellow-700 text-white"
              onClick={onOk}
            >
              {t('cli_confirm.allow')}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export default React.memo(CardCliConfirm);