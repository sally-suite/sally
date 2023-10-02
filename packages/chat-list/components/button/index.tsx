import { Button, ButtonProps } from '@chatui/core';
import React, { useState } from 'react';

interface ILogButton extends ButtonProps {
  action: string;
}

export default function index(props: ILogButton) {
  const { action, icon, onClick, ...rest } = props;
  const [loading, setLoading] = useState(false);
  const onBtnClick = async (e: any) => {
    try {
      setLoading(true);
      //   logEvent(action);
      await onClick?.(e);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Button
      loading={loading}
      icon={loading ? 'spinner' : icon}
      disabled={loading}
      onClick={onBtnClick}
      {...rest}
    >
      {props.children}
    </Button>
  );
}
