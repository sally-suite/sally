import { BubbleProps } from '@chatui/core';
import React from 'react';

export default React.memo(function Bubble(props: BubbleProps) {
  const { type, content } = props;
  return <div className={`Bubble ${type}`}>{content}</div>;
}
) 