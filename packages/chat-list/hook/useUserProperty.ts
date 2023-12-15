import { useEffect, useState } from 'react'
import sheetApi from '@api/sheet'
export default function useUserProperty(key: string, defaultValue?: any) {
    const [value, setValue] = useState(defaultValue);
    const [loading, setLoading] = useState(true);
    const setPropertyValue = async (value: any) => {
        setValue(value)
        await sheetApi.setUserProperty(key, value);
    }
    const loadValue = async () => {
        setLoading(true);
        const value = await sheetApi.getUserProperty(key);
        if (typeof value === 'undefined' || value == null) {
            setValue(defaultValue)
            sheetApi.setUserProperty(key, defaultValue);
        } else {
            setValue(value)
        }
        setLoading(false);
    }
    useEffect(() => {
        loadValue();
    }, [])
    return {
        loading,
        value,
        setValue: setPropertyValue
    }
}
