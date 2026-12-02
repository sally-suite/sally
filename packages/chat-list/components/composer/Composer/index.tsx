/* eslint-disable react/display-name */
import React, {
  useState,
  useRef,
  useEffect,
  useImperativeHandle,
  useCallback,
} from "react";
// import clsx from 'clsx';
import { IconButtonProps } from "chat-list/components/icon-button";
import { Recorder, RecorderProps } from "./Recorder";
import { Toolbar, ToolbarItemProps } from "./Toolbar";
import { InputProps } from "chat-list/components/ui/input";
import { ComposerInput } from "./ComposerInput";
import { SendButton } from "./SendButton";
import { Action } from "./Action";
export const CLASS_NAME_FOCUSING = "S--focusing";
import { XCircle, File, Image, Bot, Wand2, Paperclip, Plus } from "lucide-react";
import FileSelector from './FileSelector';
import ActionSheet from 'chat-list/components/action-sheet';
import { toggleClass } from "chat-list/utils";
import { useTranslation } from "react-i18next";
import { FileList } from './FileList'; // Add this import
import { cn } from "chat-list/lib/utils";
import { getLocalStore, setLocalStore } from "chat-list/local/local";
export type InputType = "voice" | "text";

const SEND_ON_ENTER_KEY = "composer-send-on-enter";

export type ComposerProps = {
  wideBreakpoint?: string;
  text?: string;
  textOnce?: string;
  inputOptions?: InputProps & { rows: number, autoSize: boolean };
  placeholder?: string;
  inputType?: InputType;
  onInputTypeChange?: (inputType: InputType) => void;
  recorder?: RecorderProps;
  onSend: (type: string, content: string | (File[]) | { text: string, fileList: File[] }) => void;
  onImageSend?: (file: File) => Promise<any>;
  onFocus?: (event: React.FocusEvent<HTMLTextAreaElement>) => void;
  onChange?: (value: string, event: React.ChangeEvent<Element>) => void;
  onBlur?: (event: React.FocusEvent<HTMLTextAreaElement>) => void;
  toolbar?: ToolbarItemProps[];
  onToolbarClick?: (item: ToolbarItemProps, event?: React.MouseEvent) => void;
  onAccessoryToggle?: (isAccessoryOpen: boolean) => void;
  leftActions?: IconButtonProps[];
  rightActions?: IconButtonProps[];
  /** Fold the slash action, file attach, and this many leading left actions into a plus menu. */
  collapseLeadingActions?: number;
  /** Show a subtle hint about the keyboard shortcut (Enter sends by default; click to toggle). */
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
  // setText: (text: string) => void;
  focus: () => void;
}

export const Composer = React.forwardRef<ComposerHandle, ComposerProps>(
  (props, ref) => {
    const {
      text,
      textOnce: oTextOnce,
      inputType: initialInputType = "text",
      wideBreakpoint,
      placeholder: oPlaceholder = "Please input...",
      recorder = {},
      onFocus,
      onBlur,
      onChange,
      onSend,
      onImageSend,
      onAccessoryToggle,
      toolbar = [],
      onToolbarClick,
      rightActions,
      leftActions,
      collapseLeadingActions = 0,
      showSendHint = false,
      inputOptions,
      fileConfig,
      files = [],
      onFilesChange,
      context,
      isStopping,
      onStop,
      className,
    } = props;
    const { t } = useTranslation();
    // const [text, setText] = useState(initialText);
    const [textOnce, setTextOnce] = useState("");
    const [placeholder, setPlaceholder] = useState(oPlaceholder);
    const [isAccessoryOpen, setAccessoryOpen] = useState(false);
    const [accessoryContent, setAccessoryContent] = useState("");
    const inputRef = useRef<HTMLTextAreaElement>(null!);
    const focused = useRef(false);
    const blurTimer = useRef<any>();
    const popoverTarget = useRef<any>();
    const isMountRef = useRef(false);
    const [isWide, setWide] = useState(false);
    const [fileList, setFileList] = useState<File[]>(files);
    const [menuOpen, setMenuOpen] = useState(false);
    const [menuSide, setMenuSide] = useState<'top' | 'bottom'>('top');
    const [sendOnEnter, setSendOnEnter] = useState<boolean>(
      () => getLocalStore(SEND_ON_ENTER_KEY) !== false
    );
    const menuRef = useRef<HTMLDivElement>(null);
    const plusRef = useRef<HTMLButtonElement>(null);

    const handleInputFocus = useCallback(
      (e: React.FocusEvent<HTMLTextAreaElement>) => {
        clearTimeout(blurTimer.current);
        toggleClass(CLASS_NAME_FOCUSING, true);
        focused.current = true;

        if (onFocus) {
          onFocus(e);
        }
      },
      [onFocus]
    );

    const handleInputBlur = useCallback(
      (e: React.FocusEvent<HTMLTextAreaElement>) => {
        blurTimer.current = setTimeout(() => {
          toggleClass(CLASS_NAME_FOCUSING, false);
          focused.current = false;
        }, 0);

        if (onBlur) {
          onBlur(e);
        }
      },
      [onBlur]
    );

    const send = useCallback(async () => {
      if (fileList.length > 0 && text.length > 0) {
        await onSend('parts', { text, fileList });
        setFileList([]);
        onFilesChange([]);
        return;
      }
      if (fileList.length > 0) {
        await onSend('file', fileList);
        setFileList([]);
        onFilesChange([]);
      }
      if (text) {
        await onSend("text", text);
        // setText('');
      } else if (textOnce) {
        await onSend("text", textOnce);
      }
      if (textOnce) {
        setTextOnce("");
        setPlaceholder(oPlaceholder);
      }
      if (focused.current) {
        inputRef.current.focus();
      }
    }, [oPlaceholder, onSend, text, textOnce, fileList]);

    const handleInputKeyDown = useCallback(
      (e: React.KeyboardEvent<HTMLTextAreaElement>) => {

        // 如果正在 IME 组合输入（如中文输入法），不处理键盘事件，避免拼音被发送
        if (e.nativeEvent.isComposing) {
          return;
        }

        if (!e.shiftKey && e.key == "Tab") {
          e.preventDefault();
        }
        if (e.key === "Enter") {
          if (sendOnEnter) {
            // 模式 B：Enter 发送，Shift+Enter 换行
            if (e.shiftKey) {
              // 不拦截，textarea 自然换行
              return;
            }
            e.preventDefault();
            send();
          } else {
            // 模式 A：Enter 换行，Cmd/Ctrl+Enter 发送
            if (e.metaKey || e.ctrlKey) {
              e.preventDefault();
              send();
            }
            // 普通 Enter：不拦截，textarea 自然换行
          }
        }
      },
      [send, sendOnEnter]
    );

    const handleTextChange = useCallback(
      (value: string, e: React.ChangeEvent<HTMLInputElement>) => {
        if (onChange) {
          onChange(value, e);
        }
      },
      [onChange]
    );

    const handleSendBtnClick = useCallback(
      (e: React.MouseEvent<HTMLButtonElement>) => {
        if (isStopping && onStop) {
          onStop();
        } else {
          send();
        }
        e.preventDefault();
      },
      [send, isStopping, onStop]
    );
    const inputSlash = () => {
      // onSend("text", '@');
      onChange(text+' /', null);
      if (inputRef.current)
        inputRef.current.focus();
    };
    const handleAccessoryToggle = useCallback(() => {
      setAccessoryOpen(!isAccessoryOpen);
    }, [isAccessoryOpen]);

    const handleAccessoryBlur = useCallback(() => {
      setTimeout(() => {
        setAccessoryOpen(false);
        setAccessoryContent("");
      });
    }, []);

    const handleToolbarClick = useCallback(
      (item: ToolbarItemProps, e: React.MouseEvent) => {
        if (onToolbarClick) {
          onToolbarClick(item, e);
        }
        setAccessoryOpen(false);
        if (item.render) {
          popoverTarget.current = e.currentTarget;
          setAccessoryContent(item.render);
        }
      },
      [onToolbarClick]
    );
    const handleClear = () => {
      onChange("", null);
    };

    const onFileSelect = useCallback(async (files: File[]) => {

      const oldFiles = fileList.filter((file: File) => !files.some((item: File) => item.name === file.name && item.size === file.size));
      const newFiles = oldFiles.concat(files);
      setFileList(newFiles);
      onFilesChange(newFiles);
    }, [fileList]);

    const onFileRemove = (index: number) => {
      const newFiles = fileList.filter((item, i) => i !== index);
      setFileList(newFiles);
      onFilesChange(newFiles);
    };

    useEffect(() => {
      const mq =
        wideBreakpoint && window.matchMedia
          ? window.matchMedia(`(min-width: ${wideBreakpoint})`)
          : false;

      function handleMq(e: MediaQueryListEvent) {
        setWide(e.matches);
      }

      setWide(mq && mq.matches);

      if (mq) {
        mq.addListener(handleMq);
      }
      return () => {
        if (mq) {
          mq.removeListener(handleMq);
        }
      };
    }, [wideBreakpoint]);

    // useEffect(() => {
    //   toggleClass("S--wide", isWide);
    //   if (!isWide) {
    //     setAccessoryContent("");
    //   }
    // }, [isWide]);

    useEffect(() => {
      if (isMountRef.current && onAccessoryToggle) {
        onAccessoryToggle(isAccessoryOpen);
      }
    }, [isAccessoryOpen, onAccessoryToggle]);

    useEffect(() => {
      if (oTextOnce) {
        setTextOnce(oTextOnce);
        setPlaceholder(oTextOnce);
      } else {
        setTextOnce("");
        setPlaceholder(oPlaceholder);
      }
    }, [oPlaceholder, oTextOnce]);

    useEffect(() => {
      isMountRef.current = true;
    }, []);

    useEffect(() => {
      setFileList(files);
    }, [files]);

    useEffect(() => {
      const menu = menuRef.current;
      if (!menu) return;
      if (menuOpen) {
        menu.removeAttribute('inert');
      } else {
        menu.setAttribute('inert', '');
      }
    }, [menuOpen]);

    useEffect(() => {
      if (!menuOpen) return;
      const onPointerDown = (event: MouseEvent) => {
        const target = event.target as Node;
        if (menuRef.current?.contains(target) || plusRef.current?.contains(target)) return;
        setMenuOpen(false);
      };
      document.addEventListener('mousedown', onPointerDown);
      return () => document.removeEventListener('mousedown', onPointerDown);
    }, [menuOpen]);

    useImperativeHandle(ref, () => ({
      setPlaceholder,
      // setText,
      getText() {
        return inputRef.current.value;
      },
      focus: () => {
        inputRef.current.focus();
      },
    }));

    const renderImageSelector = (fileConfig: any) => {
      if (!fileConfig) {
        return null;
      }
      const { accept, ...rest } = fileConfig;
      if (accept?.image) {
        const config = {
          accept: {
            image: true,
          },
          ...rest
        };
        return (
          <Action
            // className=" ml-1"
            title={t('base:common.upload_image')}
          >
            <FileSelector icon={Image} config={config} onSelect={onFileSelect} />
          </Action>
        );
      }
      return null;
    };
    const renderFileSelector = (fileConfig: any, menu = false) => {
      if (!fileConfig) {
        return null;
      }
      const { accept, ...rest } = fileConfig;
      const actions = [];
      // if (accept?.text) {
      //   const config = {
      //     accept: {
      //       text: accept?.text,
      //       image: accept?.image,
      //       xlsx: accept?.xlsx
      //     },
      //     ...rest
      //   };
      //   actions.push(
      //     <Action
      //     // className=" ml-1"
      //     // title={t('base:common.upload_file_tip')}
      //     >
      //       <FileSelector icon={Upload} config={config} onSelect={onFileSelect} />
      //     </Action>
      //   )
      // }

      // if (accept?.xlsx) {
      //   const config = {
      //     accept: {
      //       xlsx: accept?.xlsx
      //     },
      //     ...rest
      //   };
      //   actions.push(
      //     <Action
      //       // className=" ml-1"
      //       title={t('base:common.upload_excel_tip')}
      //     >
      //       <FileSelector icon={FileSpreadsheet} config={config} onSelect={onFileSelect} />
      //     </Action>
      //   )
      // }

      const config = {
        accept: {
          text: accept?.text,
          image: accept?.image,
          xlsx: accept?.xlsx
        },
        ...rest
      };
      const menuItemClass = "flex w-full items-center justify-start gap-2 rounded-md px-2 py-1.5 text-sm text-popover-foreground hover:bg-accent";
      if (menu) {
        return (
          <FileSelector
            icon={Paperclip}
            config={config}
            label={t('base:common.upload_file_tip')}
            className={menuItemClass}
            onSelect={(files) => {
              onFileSelect(files);
              setMenuOpen(false);
            }}
          />
        );
      }
      actions.push(
        <Action
          className="sm:h-9 sm:px-1"
          title={t('base:common.upload_file_tip')}
        >
          <FileSelector icon={Paperclip} config={config} onSelect={onFileSelect} />
        </Action>
      );
      return actions;
    };
    const renderFileIcon = (file: File) => {
      if (file.type.startsWith('image')) {
        return <Image height={14} width={14} />;
      }
      return <File height={14} width={14} />;
    };

    const hasToolbar = toolbar.length > 0;
    const shouldFoldLeading = collapseLeadingActions > 0;
    const actionList = leftActions || [];
    const foldedActions = shouldFoldLeading ? actionList.slice(0, collapseLeadingActions) : [];
    const inlineActions = shouldFoldLeading ? actionList.slice(collapseLeadingActions) : actionList;
    const menuItemClass = "flex w-full items-center justify-start gap-2 rounded-md px-2 py-1.5 text-left text-sm text-popover-foreground hover:bg-accent";

    // 发送快捷键：macOS 为 ⌘ + Enter，Windows/Linux 为 Ctrl + Enter
    const isMacPlatform = typeof navigator !== 'undefined' &&
      /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
    const sendShortcutKey = isMacPlatform ? '⌘' : 'Ctrl';
    const sendHintText = sendOnEnter
      ? t('base:common.send_hint_send_on_enter', 'Enter to send · Shift + Enter for a new line')
      : t('base:common.send_hint', 'Enter for a new line · {{shortcut}} + Enter to send', { shortcut: sendShortcutKey });

    const toggleSendMode = useCallback(() => {
      setSendOnEnter((prev) => {
        const next = !prev;
        setLocalStore(SEND_ON_ENTER_KEY, next);
        return next;
      });
    }, []);

    const inputProps = {
      ...inputOptions,
      value: text,
      inputRef,
      placeholder,
      onFocus: handleInputFocus,
      onBlur: handleInputBlur,
      onKeyDown: handleInputKeyDown,
      onChange: handleTextChange,
      onImageSend,
    };

    return (
      <>
        <div id="message-input" className={cn("relative p-0 pb-0 flex flex-col bg-white dark:bg-secondary border border-primary dark:border-border rounded-md", className)}>
          {
            !!context && (
              <div className="text-sm p-0">
                {context}
              </div>
            )
          }
          <div className="w-full relative">
            <ComposerInput invisible={false} {...inputProps} />
            {text && (
              <XCircle onClick={handleClear} className=" absolute top-1 w-5 h-5 right-1 sm:top-2 sm:right-2 opacity-50 text-gray-500 dark:text-muted-foreground cursor-pointer" />
            )}
          </div>

          <FileList
            fileList={fileList}
            onFileRemove={onFileRemove}
          />

          {showSendHint && (
            <div className="flex justify-end px-2 pt-0.5">
              <button
                type="button"
                onClick={toggleSendMode}
                title={t('base:common.send_mode_toggle', 'Click to switch send shortcut')}
                aria-label={t('base:common.send_mode_toggle', 'Click to switch send shortcut')}
                className="truncate select-none text-[11px] leading-none text-gray-400 dark:text-muted-foreground hover:text-gray-600 dark:hover:text-foreground hover:underline cursor-pointer transition-colors"
              >
                {sendHintText}
              </button>
            </div>
          )}

          <div className="flex flex-row w-full h-7 sm:h-9 justify-between bg-white dark:bg-secondary rounded-md">
            <div className="flex flex-row items-center">
              {recorder.canRecord && <Recorder {...recorder} />}
              {shouldFoldLeading ? (
                <div className="relative">
                  <div
                      ref={menuRef}
                      aria-hidden={!menuOpen}
                      className={cn(
                        "absolute left-0 z-30 w-44 rounded-md border bg-popover p-1 text-popover-foreground shadow-xl transition-all duration-200 ease-out",
                        menuSide === 'top' ? "bottom-full mb-1 origin-bottom" : "top-full mt-1 origin-top",
                        menuOpen
                          ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
                          : "pointer-events-none scale-95 opacity-0",
                        !menuOpen && (menuSide === 'top' ? "translate-y-1" : "-translate-y-1")
                      )}
                    >
                      <button
                        type="button"
                        className={menuItemClass}
                        onClick={() => {
                          inputSlash();
                          setMenuOpen(false);
                        }}
                      >
                        <Wand2 className="h-4 w-4 shrink-0" />
                        <span>{t('base:common.skill', 'Skills')}</span>
                      </button>
                      {renderFileSelector(fileConfig, true)}
                      {foldedActions.map((action, index) => (
                        <React.Fragment key={index}>
                          {React.isValidElement(action.children)
                            ? React.cloneElement(
                                action.children as React.ReactElement<{
                                  presentation?: string;
                                  menuItemClass?: string;
                                  onMenuAction?: () => void;
                                }>,
                                {
                                  presentation: 'menu',
                                  menuItemClass,
                                  onMenuAction: () => setMenuOpen(false),
                                },
                              )
                            : action.children}
                        </React.Fragment>
                      ))}
                  </div>
                  <button
                    ref={plusRef}
                    type="button"
                    title={t('base:common.more', 'More')}
                    aria-label={t('base:common.more', 'More')}
                    aria-expanded={menuOpen}
                    className="flex items-center justify-center h-7 sm:h-9 px-1 sm:ml-1 text-gray-500 dark:text-muted-foreground"
                    onClick={() => {
                      if (!menuOpen && plusRef.current) {
                        const rect = plusRef.current.getBoundingClientRect();
                        const spaceAbove = rect.top;
                        const spaceBelow = window.innerHeight - rect.bottom;
                        setMenuSide(spaceBelow > spaceAbove ? 'bottom' : 'top');
                      }
                      setMenuOpen((open) => !open);
                    }}
                  >
                    <Plus className={cn("h-[18px] w-[18px] transition-transform duration-200 ease-out", menuOpen && "rotate-45")} />
                  </button>
                </div>
              ) : (
                <Action
                  className="sm:h-9 sm:px-1 sm:ml-1"
                  icon={Wand2}
                  onClick={inputSlash}
                />
              )}
              {hasToolbar && (
                <Action
                  className="sm:h-9 sm:px-1"
                  icon={Bot}
                  title={t('base:common.show_agents')}
                  onClick={handleAccessoryToggle}
                  aria-label={
                    isAccessoryOpen ? "close toolbar" : "expand toolbar"
                  }
                />
              )}
              {/* {
                renderImageSelector(fileConfig)
              } */}
              {!shouldFoldLeading && renderFileSelector(fileConfig)}
              {inlineActions.map((action, index: number) => (
                <Action key={index} className="sm:h-9 sm:px-1" {...action} />
              ))}
            </div>
            <div className="flex flex-row">
              {rightActions.map((action, index: number) => (
                <Action key={index} className="mr-1 sm:h-9 sm:px-1" {...action} />
              ))}
              <SendButton
                onClick={handleSendBtnClick}
                disabled={!(text || textOnce)}
                isStopping={isStopping}
                className="sm:h-9 sm:w-9"
                title={showSendHint ? sendHintText : undefined}
              />
            </div>
          </div>
        </div>
        {/* {isAccessoryOpen && (
          <AccessoryWrap onClickOutside={handleAccessoryBlur}>
            {accessoryContent || (
              <Toolbar items={toolbar} onClick={handleToolbarClick} />
            )}
          </AccessoryWrap>
        )} */}
        <ActionSheet open={isAccessoryOpen} title="" onClose={handleAccessoryBlur}>
          <Toolbar items={toolbar} onClick={handleToolbarClick} />
        </ActionSheet>
      </>
    );
  }
);
