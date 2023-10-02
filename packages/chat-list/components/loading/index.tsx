import { Icon } from '@chatui/core';
import React from 'react';

export default function Loading() {
  return (
    <div className="w-full h-screen flex justify-center items-center">
      <Icon type="spinner" spin className=" text-2xl" />
    </div>
  );
}
