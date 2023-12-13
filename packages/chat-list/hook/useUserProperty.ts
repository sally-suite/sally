import { useEffect, useState } from 'react'
import sheetApi from '@api/sheet'
export default function useUserProperty(key: string, defaultValue?: any) {
    const [value, setValue] = useState(defaultValue)
    const setPropertyValue = (value: any) => {
        sheetApi.setUserProperty(key, value);
        setValue(value)
    }
    const loadValue = async () => {
        const value = await sheetApi.getUserProperty(key);
        if (typeof value === 'undefined') {
            setValue(defaultValue)
        } else {
            setValue(value)
        }
    }
    useEffect(() => {
        loadValue();
    }, [])
    return {
        value,
        setValue: setPropertyValue
    }
}
