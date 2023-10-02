import React from 'react';
import { ClickOutside } from '@chatui/core/lib/components/ClickOutside';

interface AccessoryWrapProps {
  onClickOutside: () => void;
  children: React.ReactNode;
}

export const AccessoryWrap = ({
  onClickOutside,
  children,
}: AccessoryWrapProps) => (
  <ClickOutside onClick={onClickOutside}>{children}</ClickOutside>
);
