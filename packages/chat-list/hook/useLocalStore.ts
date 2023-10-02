import { setLocalStore, getLocalStore } from 'chat-list/local/local';
import React, { useState } from 'react'

export default function useLocalStore(key: string, defaultValue?: any) {
    const [value, setValue] = useState(getLocalStore(key) || defaultValue)
    const setLocalValue = (value: any) => {
        setLocalStore(key, value)
        setValue(value)
    }
    return {
        value,
        setValue: setLocalValue
    }
}
