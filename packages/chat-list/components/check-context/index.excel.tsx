import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, LucideMousePointerSquareDashed, X } from 'lucide-react';
import sheetApi from '@api/sheet';
import { cn } from 'chat-list/lib/utils';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useTranslation } from 'react-i18next';
import './index.less';
import InputContext from '../input-context';

const memStore: any = {
    init: false,
    status: 'uncheck',
    heads: [],
    questions: []
};


export default function CheckContext({ className = '' }: { className?: string }) {
    const [status, setStatus] = useState<'uncheck' | 'running' | 'success' | 'failed' | 'suggest'>(memStore.status);
    const dataContextItems = useComposerStore((s) => s.dataContextItems);
    const setDataContextItems = useComposerStore((s) => s.setDataContextItems);
    const removeDataContextItemByType = useComposerStore((s) => s.removeDataContextItemByType);
    const messages = useSessionStore((s) => s.messages);
    const plugin = useAgentStore((s) => s.plugin);
    const contextType = plugin.memory.length > 0 ? 'address' : 'sample';
    const { t } = useTranslation(['base']);
    const [address, setAddress] = useState('');
    const lastAddress = useRef({ address: '' });
    const updatingRef = useRef(false);

    const hasSheetRange = dataContextItems?.some(item => item.type === 'sheet_range');

    const onDeselect = async () => {
        removeDataContextItemByType?.('sheet_range');
    };
    const initEvent = async () => {
        return sheetApi?.registSelectEvent?.(async () => {
            if (plugin.memory.length > 0) {
                updateContext('address');
                return;
            }
            updateContext('sample');
        });
    };

    const updateContext = async (contextType: 'address' | 'sample' = 'sample') => {
        if (updatingRef.current) {
            return;
        }
        updatingRef.current = true;
        try {
            setStatus('running');

            const currentAddress = await sheetApi.getRangeA1Notation();
            if (currentAddress) {
                const addrPart = currentAddress.indexOf('!') > -1 ? currentAddress.split('!')[1] : currentAddress;
                if (lastAddress.current.address == addrPart) {
                    setStatus('success');
                    return;
                }
            }

            const sheetInfo = await sheetApi.getSheetInfo();

            if (!sheetInfo) {
                return;
            }
            const address = sheetInfo.activeRange.split('!')[1];

            if (lastAddress.current.address == address) {
                setStatus('success');
                return;
            }

            lastAddress.current.address = address;
            setAddress(address);
            if (contextType == 'sample') {
                setDataContextItems?.([{
                    type: 'sheet_range',
                    data: sheetInfo,
                    hint: 'The user is currently working on this sheet range. Use this data to understand the context of the user\'s request.'
                }]);
            } else {
                const info = {
                    activeRange: sheetInfo.activeRange,
                    filePath: sheetInfo.filePath,
                };
                setDataContextItems?.([{
                    type: 'sheet_range',
                    data: info,
                    hint: 'The user is currently working on this sheet range. Use this data to understand the context of the user\'s request.'
                }]);
            }
            setStatus('success');
        } finally {
            updatingRef.current = false;
            setStatus('success');
        }
    };

    const init = async () => {
        await updateContext(contextType);
        const unregist = await initEvent();
        return unregist;
    };

    useEffect(() => {
        const unregist = init();
        return () => {
            if (unregist) {
                unregist.then((unreg: any) => {
                    unreg?.();
                });
            }
        };
    }, []);

    useEffect(() => {
        if (messages.length == 0) {
            lastAddress.current.address = '';
            updateContext('sample');
        }
    }, [messages]);

    if (!hasSheetRange) {
        return null;
    }

    return (
        <InputContext/>
    )

    // return (
    //     <div className={cn('flex flex-row items-center h-6 mb-1 px-1 w-auto text-sm bg-white dark:bg-card border-b dark:border-border justify-start sm:w-auto  rounded-t-sm relative', className)}>
    //         <div
    //             className='flex flex-row items-center text-sm ml-1 space-x-1 cursor-pointer flex-1 overflow-hidden'
    //             onClick={() => {
    //                 updateContext(contextType)
    //             }}
    //         >
    //             <LucideMousePointerSquareDashed className='h-4 w-4 dark:text-muted-foreground' />
    //             <span className='dark:text-muted-foreground'>
    //                 {address}
    //             </span>
    //             <span className={cn(
    //                 'border-none cursor-pointer ml-1',
    //                 status == 'running' ? " text-gray-300" : ""
    //             )}
    //                 onClick={() => {
    //                     updateContext(contextType)
    //                 }}
    //             >
    //                 <RefreshCw className={cn(
    //                     'h-4 w-4 dark:text-muted-foreground',
    //                     status == 'running' ? "rotate" : ""
    //                 )} />
    //             </span>
    //         </div>
    //         <span className='cursor-pointer mr-1' onClick={onDeselect}>
    //             <X height={16} width={16} className='text-gray-500 dark:text-muted-foreground' />
    //         </span>
    //     </div >
    // );
}