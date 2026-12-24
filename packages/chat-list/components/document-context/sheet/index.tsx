import React, { useEffect, useRef } from 'react';
import sheetApi from '@api/sheet';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import InputContext from '../../input-context';

export default function CheckContext({ className = '' }: { className?: string }) {
    const dataContextItems = useComposerStore((s) => s.dataContextItems);
    const setDataContextItems = useComposerStore((s) => s.setDataContextItems);
    const lastAddress = useRef('');

    const hasSheetRange = dataContextItems?.some(item => item.type === 'sheet_range');

    const init = async () => {
        return sheetApi?.registSelectEvent?.(async ({ address, sheetName }: { address: string, sheetName?: string }) => {
            if (!address || address === lastAddress.current) {
                return;
            }
            lastAddress.current = address;
            setDataContextItems?.([{
                type: 'sheet_range',
                data: { address, sheetName },
                hint: 'The user is currently working on this sheet range. Use this data to understand the context of the user\'s request.'
            }]);
        });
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

    if (!hasSheetRange) {
        return null;
    }
    return (
        <InputContext/>
    )

}