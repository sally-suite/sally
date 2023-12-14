import { Loader2 } from 'lucide-react';
import React from 'react';
import { cn } from 'chat-list/lib/utils';
export default function Loading({ className }: { className?: string }) {
  return (
    <div className={cn('w-full h-screen flex justify-center items-center', className)}>
      {/* <Icon type="spinner" spin className=" text-2xl" /> */}
      <Loader2 height={20} width={20} className='rotate' />
    </div>
  );
}
