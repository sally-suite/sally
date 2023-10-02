import React from 'react';
import {
  IconButton,
  IconButtonProps,
} from '@chatui/core/lib/components/IconButton';

export const Action = (props: IconButtonProps) => (
  <div className="Composer-actions" data-action-icon={props.icon}>
    <IconButton {...props} />
  </div>
);
