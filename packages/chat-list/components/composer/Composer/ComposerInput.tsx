import React, { useState, useEffect, useCallback } from 'react';
import clsx from 'clsx';
// import { Input, InputProps } from '@chatui/core/lib/components/Input';
import { SendConfirm } from '@chatui/core/lib/components/SendConfirm';
import riseInput from './riseInput';
import parseDataTransfer from '@chatui/core/lib/utils/parseDataTransfer';
import canUse from '@chatui/core/lib/utils/canUse';
import Input, { InputProps } from './Input';

const canTouch = canUse('touch');

interface ComposerInputProps extends InputProps {
  invisible?: boolean;
  inputRef: React.MutableRefObject<HTMLTextAreaElement>;
  onImageSend?: (file: File) => Promise<any>;
}

export const ComposerInput = ({
  inputRef,
  invisible = false,
  onImageSend,
  value,
  ...rest
}: ComposerInputProps) => {
  const [pastedImage, setPastedImage] = useState<File | null>(null);

  const handlePaste = useCallback((e: React.ClipboardEvent<any>) => {
    parseDataTransfer(e, setPastedImage);
  }, []);

  const handleImageCancel = useCallback(() => {
    setPastedImage(null);
  }, []);

  const handleImageSend = useCallback(() => {
    if (onImageSend && pastedImage) {
      Promise.resolve(onImageSend(pastedImage)).then(() => {
        setPastedImage(null);
      });
    }
  }, [onImageSend, pastedImage]);

  useEffect(() => {
    if (canTouch && inputRef.current) {
      const $composer = document.querySelector('.Composer');
      riseInput(inputRef.current, $composer);
    }
  }, [inputRef]);
  return (
    <div className={clsx({ 'S--invisible': invisible })}>
      <Input
        className="Composer-input"
        rows={2}
        autoSize
        enterKeyHint="send"
        onPaste={onImageSend ? handlePaste : undefined}
        ref={inputRef}
        value={value}
        {...rest}
      />
      {pastedImage && (
        <SendConfirm
          file={pastedImage}
          onCancel={handleImageCancel}
          onSend={handleImageSend}
        />
      )}
    </div>
  );
};
