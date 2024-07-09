import { setChromeStore, getChromeStore } from 'chat-list/local/local';
import { useEffect, useState } from 'react'

export default function useChromeStore<T>(key: string, defaultValue?: any): { value: T, setValue: (value: T) => void, reload?: () => void } {
    const [value, setValue] = useState(defaultValue);

    const setLocalValue = (value: any) => {
        setChromeStore(key, value)
        setValue(value)
    }
    const init = async () => {
        const currentValue = await getChromeStore(key);
        const val = (typeof currentValue === 'undefined' || currentValue == null || currentValue === '') ? defaultValue : currentValue;
        setValue(val);
    }

    useEffect(() => {
        init();
    }, [key]);

    return {
        value,
        setValue: setLocalValue,
    }
}
