/* eslint-disable react/display-name */
/**
 * Mobile variant of the Composer (Capacitor shell builds only).
 *
 * Desktop keeps `Composer/index.tsx`; webpack resolve.extensions prefers
 * `.mobile.tsx` in the mobile build, so this file never ships to desktop
 * or enterprise bundles.
 *
 * Differences vs desktop:
 * - Two-row card: row 1 is the auto-growing input (1 -> ~5 lines), row 2 is
 *   the toolbar: `+` menu on the left, rightActions + send on the right.
 * - All low-frequency actions (skills, upload, leftActions, Enter mode)
 *   live in the `+` bottom sheet (PlusSheet).
 * - Soft-keyboard Enter: default newline; toggling "Enter to send" in the
 *   `+` menu persists to the same `composer-send-on-enter` store as desktop.
 * - No autofocus on mount (would pop the soft keyboard immediately).
 */
import React, {
  useState,
  useRef,
  useEffect,
  useImperativeHandle,
  useCallback,
  useMemo,
} from 'react';
import { InputProps } from 'chat-list/components/ui/input';
import { IconButtonProps } from 'chat-list/components/icon-button';
import { cn } from 'chat-list/lib/utils';
import { getLocalStore, setLocalStore } from 'chat-list/local/local';
import { useTranslation } from 'react-i18next';
import { SendButton } from './SendButton';
import { Action } from './Action';
import { FileList } from './FileList';
import { PlusSheet } from './PlusSheet';
import { Plus } from 'lucide-react';
import PermissionModeSelect from 'chat-list/components/permission-mode-select';

export type InputType = 'voice' | 'text';

const SEND_ON_ENTER_KEY = 'composer-send-on-enter';
const TEXTAREA_MAX_HEIGHT = 120;

export type ComposerProps = {
  wideBreakpoint?: string;
  text?: string;
  textOnce?: string;
  inputOptions?: InputProps & { rows: number, autoSize: boolean };
  placeholder?: string;
  inputType?: InputType;
  onInputTypeChange?: (inputType: InputType) => void;
  recorder?: Record<string, unknown>;
  onSend: (type: string, content: string | (File[]) | { text: string, fileList: File[] }) => void;
  onImageSend?: (file: File) => Promise<any>;
  onFocus?: (event: React.FocusEvent<HTMLTextAreaElement>) => void;
  onChange?: (value: string, event: React.ChangeEvent<Element>) => void;
  onBlur?: (event: React.FocusEvent<HTMLTextAreaElement>) => void;
  toolbar?: unknown[];
  onToolbarClick?: (item: unknown, event?: React.MouseEvent) => void;
  onAccessoryToggle?: (isAccessoryOpen: boolean) => void;
  leftActions?: IconButtonProps[];
  rightActions?: IconButtonProps[];
  collapseLeadingActions?: number;
  showSendHint?: boolean;
  fileConfig?: any;
  files?: File[];
  onFilesChange?: (files: File[]) => void;
  context?: React.ReactNode;
  isStopping?: boolean;
  onStop?: () => void;
  className?: string;
};

export interface ComposerHandle {
  setPlaceholder: (placeholder: string) => void;
  getText: () => string;
  focus: () => void;
}

export const Composer = React.forwardRef<ComposerHandle, ComposerProps>(
  (props, ref) => {
    const {
      text,
      placeholder: oPlaceholder = 'Please input...',
      inputOptions,
      onSend,
      onChange,
      rightActions,
      leftActions,
      fileConfig,
      files = [],
      onFilesChange,
      context,
      isStopping,
      onStop,
      className,
    } = props;
    const { t } = useTranslation();
    const [placeholder, setPlaceholder] = useState(oPlaceholder);
    const [fileList, setFileList] = useState<File[]>(files);
    const [menuOpen, setMenuOpen] = useState(false);
    // Mobile default: Enter inserts a newline, sending goes through the
    // send button. Unlike desktop there is no Ctrl/Cmd modifier on the
    // soft keyboard, so an unset store must NOT fall back to "send".
    const [sendOnEnter, setSendOnEnter] = useState<boolean>(
      () => getLocalStore(SEND_ON_ENTER_KEY) === true
    );
    const textareaRef = useRef<HTMLTextAreaElement>(null!);
    const disabled = inputOptions?.disabled === true;

    // Permission mode stays inline next to `+` (mirrors the desktop bar),
    // identified by component identity; the rest of leftActions go to the
    // `+` sheet. Rendering the child as-is keeps its own toolbar trigger.
    const [permissionActions, menuActions] = useMemo(() => {
      const permission: IconButtonProps[] = [];
      const menu: IconButtonProps[] = [];
      (leftActions || []).forEach((action) => {
        const child: unknown = action.children;
        if (React.isValidElement(child) && child.type === PermissionModeSelect) {
          permission.push(action);
        } else {
          menu.push(action);
        }
      });
      return [permission, menu];
    }, [leftActions]);

    useEffect(() => {
      setPlaceholder(oPlaceholder);
    }, [oPlaceholder]);

    useEffect(() => {
      setFileList(files);
    }, [files]);

    // Auto-size: 1 line resting, grows with content up to ~5 lines.
    useEffect(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.style.height = 'auto';
      const next = Math.min(el.scrollHeight, TEXTAREA_MAX_HEIGHT);
      el.style.height = `${next}px`;
      el.style.overflowY = el.scrollHeight > TEXTAREA_MAX_HEIGHT ? 'auto' : 'hidden';
    }, [text]);

    const send = useCallback(async () => {
      if (fileList.length > 0 && text.length > 0) {
        await onSend('parts', { text, fileList });
        setFileList([]);
        onFilesChange?.([]);
        return;
      }
      if (fileList.length > 0) {
        await onSend('file', fileList);
        setFileList([]);
        onFilesChange?.([]);
        return;
      }
      if (text) {
        await onSend('text', text);
      }
    }, [onSend, text, fileList, onFilesChange]);

    const handleSendClick = useCallback(() => {
      if (isStopping && onStop) {
        onStop();
        return;
      }
      send();
    }, [isStopping, onStop, send]);

    const handleKeyDown = useCallback(
      (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.nativeEvent.isComposing) {
          return;
        }
        if (e.key !== 'Enter' || e.shiftKey) {
          return;
        }
        if (!sendOnEnter) {
          // Soft-keyboard Enter inserts a newline; sending is button-only.
          return;
        }
        e.preventDefault();
        send();
      },
      [send, sendOnEnter]
    );

    const insertSlash = useCallback(() => {
      onChange?.(`${text || ''} /`, null);
      textareaRef.current?.focus();
    }, [onChange, text]);

    const onFileSelect = useCallback((selected: File[]) => {
      const oldFiles = fileList.filter(
        (file: File) => !selected.some(
          (item: File) => item.name === file.name && item.size === file.size
        )
      );
      const next = oldFiles.concat(selected);
      setFileList(next);
      onFilesChange?.(next);
    }, [fileList, onFilesChange]);

    const onFileRemove = useCallback((index: number) => {
      const next = fileList.filter((_, i) => i !== index);
      setFileList(next);
      onFilesChange?.(next);
    }, [fileList, onFilesChange]);

    const handleFilesSelected = useCallback((selected: File[]) => {
      onFileSelect(selected);
      setMenuOpen(false);
    }, [onFileSelect]);

    const toggleSendMode = useCallback(() => {
      setSendOnEnter((prev) => {
        const next = !prev;
        setLocalStore(SEND_ON_ENTER_KEY, next);
        return next;
      });
    }, []);

    useImperativeHandle(ref, () => ({
      setPlaceholder,
      getText() {
        return textareaRef.current?.value ?? '';
      },
      focus: () => {
        textareaRef.current?.focus();
      },
    }));

    return (
      <>
        <div className={cn('relative flex w-full flex-col', className)}>
          {!!context && (
            <div className="mb-1">
              {context}
            </div>
          )}
          <FileList fileList={fileList} onFileRemove={onFileRemove} />
          <div className="flex flex-col rounded-[18px] border border-primary bg-white px-1 py-1 dark:border-border dark:bg-secondary">
            <textarea
              ref={textareaRef}
              rows={1}
              value={text || ''}
              placeholder={placeholder}
              disabled={disabled}
              enterKeyHint={sendOnEnter ? 'send' : 'enter'}
              onKeyDown={handleKeyDown}
              onChange={(e) => onChange?.(e.target.value, e)}
              // text-base (16px) keeps iOS Safari from zooming on focus.
              className="flex-1 resize-none border-none bg-transparent px-1 py-2 text-base leading-5 text-foreground placeholder:text-gray-400 focus:outline-none focus:border-none disabled:opacity-60"
              style={{ maxHeight: TEXTAREA_MAX_HEIGHT }}
            />
            <div className="flex min-h-8 items-center justify-between">
              <div className="flex items-center">
                <button
                  type="button"
                  title={t('base:common.more', 'More')}
                  aria-label={t('base:common.more', 'More')}
                  aria-expanded={menuOpen}
                  className="-ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-500 dark:text-muted-foreground"
                  onClick={() => setMenuOpen(true)}
                >
                  <Plus className="h-5 w-5" />
                </button>
                {permissionActions.map((action, index: number) => (
                  <React.Fragment key={index}>{action.children}</React.Fragment>
                ))}
              </div>
              <div className="flex items-center">
                {(rightActions || []).map((action, index: number) => (
                  <Action key={index} className="h-8 shrink-0 px-0.5" {...action} />
                ))}
                <SendButton
                  onClick={handleSendClick}
                  disabled={!(text || fileList.length > 0)}
                  isStopping={isStopping}
                  className="h-8 w-8 shrink-0"
                />
              </div>
            </div>
          </div>
          <div className="pb-safe" />
        </div>
        <PlusSheet
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          onSkill={insertSlash}
          fileConfig={fileConfig}
          onFilesSelected={handleFilesSelected}
          leadingActions={menuActions}
          sendOnEnter={sendOnEnter}
          onToggleSendMode={toggleSendMode}
        />
      </>
    );
  }
);

export default Composer;
