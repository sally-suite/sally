import { setLocalStore, getLocalStore } from 'chat-list/local/local';
import React, { useMemo, useState } from 'react'

export default function useLocalStore(key: string, defaultValue?: any) {
    const currentValue = useMemo(() => {
        return getLocalStore(key);
    }, [key]);
    const val = (typeof currentValue === 'undefined' || currentValue == null) ? defaultValue : currentValue;
    const [value, setValue] = useState(val);

    const setLocalValue = (value: any) => {
        setLocalStore(key, value)
        setValue(value)
    }
    return {
        value,
        setValue: setLocalValue
    }
}
