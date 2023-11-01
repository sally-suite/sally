import { Loader2 } from 'lucide-react';
import React from 'react';

export default function Loading() {
  return (
    <div className="w-full h-screen flex justify-center items-center">
      {/* <Icon type="spinner" spin className=" text-2xl" /> */}
      <Loader2 height={20} width={20} className='rotate' />
    </div>
  );
}
