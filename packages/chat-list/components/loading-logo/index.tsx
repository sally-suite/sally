import Icon from '../icon';
import React from 'react';

export default function Loading() {
  return (
    <div className="w-full h-screen flex justify-center items-center fadeInOut">
      <Icon
        name="logo"
        style={{
          height: 60,
          width: 60,
        }}
      />
    </div>
  );
}
