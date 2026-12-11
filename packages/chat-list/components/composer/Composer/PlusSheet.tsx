/**
 * Mobile `+` menu: a bottom action sheet (ActionSheet resolves to the
 * mobile Sheet variant in mobile builds) holding every low-frequency
 * composer capability: skills, file upload, collapsed left actions and
 * the soft-keyboard Enter send-mode toggle.
 */
import React from 'react';
import { CornerDownLeft, Paperclip, Wand2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import ActionSheet from 'chat-list/components/action-sheet';
import { IconButtonProps } from 'chat-list/components/icon-button';
import FileSelector from './FileSelector';

interface PlusSheetProps {
  open: boolean;
  onClose: () => void;
  onSkill: () => void;
  fileConfig?: any;
  onFilesSelected: (files: File[]) => void;
  leadingActions: IconButtonProps[];
  sendOnEnter: boolean;
  onToggleSendMode: () => void;
}

type MenuChildProps = {
  presentation?: string;
  menuItemClass?: string;
  onMenuAction?: () => void;
};

const menuItemClass =
  'flex w-full items-center justify-start gap-3 rounded-lg px-3 py-3 text-left text-base text-popover-foreground active:bg-accent';

export const PlusSheet = ({
  open,
  onClose,
  onSkill,
  fileConfig,
  onFilesSelected,
  leadingActions,
  sendOnEnter,
  onToggleSendMode,
}: PlusSheetProps) => {
  const { t } = useTranslation();

  return (
    <ActionSheet open={open} onClose={onClose}>
      <div className="flex flex-col gap-1 px-2 pb-2">
        <button
          type="button"
          className={menuItemClass}
          onClick={() => {
            onSkill();
            onClose();
          }}
        >
          <Wand2 className="h-5 w-5 shrink-0" />
          <span>{t('base:common.skill', 'Skills')}</span>
        </button>
        {!!fileConfig && (
          <FileSelector
            icon={Paperclip}
            config={fileConfig}
            label={t('base:common.upload_file_tip', 'Upload file')}
            className={menuItemClass}
            onSelect={onFilesSelected}
          />
        )}
        {leadingActions.map((action, index) => (
          <React.Fragment key={index}>
            {React.isValidElement(action.children)
              ? React.cloneElement(
                action.children as React.ReactElement<MenuChildProps>,
                {
                  presentation: 'menu',
                  menuItemClass,
                  // Do NOT close this sheet here: child actions like MCP
                  // call onMenuAction when opening their own dialog, and
                  // this Sheet unmounts its content on close, which would
                  // kill the child dialog the moment it appears. The child
                  // overlay renders in a portal above this sheet; after it
                  // closes, the menu is still here. Skills/upload/toggle
                  // close the sheet explicitly via onClose.
                },
              )
              : (
                <div className={menuItemClass}>
                  {action.children}
                </div>
              )}
          </React.Fragment>
        ))}
        <button
          type="button"
          className={menuItemClass}
          onClick={() => {
            onToggleSendMode();
            onClose();
          }}
        >
          <CornerDownLeft className="h-5 w-5 shrink-0" />
          <span className="flex-1 text-left">
            {sendOnEnter
              ? t('base:common.mobile_enter_sends', 'Enter to send · tap to switch to newline')
              : t('base:common.mobile_enter_newline', 'Enter for a new line · tap to switch to send')}
          </span>
        </button>
      </div>
    </ActionSheet>
  );
};

export default PlusSheet;
