import React, { useEffect, useRef } from 'react';
import sheetApi from '@api/sheet';
import useChatState from 'chat-list/hook/useChatState';
import InputContext from '../../input-context';

export default function CheckContext({ className = '' }: { className?: string }) {
    const { dataContextItems, setDataContextItems } = useChatState();
    const lastAddress = useRef('');

    const hasSheetRange = dataContextItems?.some(item => item.type === 'sheet_range');

    const init = async () => {
        return sheetApi?.registSelectEvent?.(async ({ address, sheetName }: { address: string, sheetName?: string }) => {
            // 地址没变化时不重复更新上下文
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