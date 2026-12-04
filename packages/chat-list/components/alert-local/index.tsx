import React from 'react'
import { Alert, AlertDescription, AlertTitle } from '../ui/alert'
import { AlertCircle, XCircle } from 'lucide-react'
import useLocalStore from 'chat-list/hook/useLocalStore'

export default function AlertLocal({ hideIcon, storeKey, icon, title, description, children }: { hideIcon: boolean, storeKey: string, icon?: React.ReactNode, title?: string, description?: React.ReactNode, children?: React.ReactNode }) {
    const { value: display, setValue: setDisplay } = useLocalStore(storeKey, '0');
    const closeTip = () => {
        setDisplay('1');
    }
    if (display === '1') {
        return null;
    }
    return (
        <Alert className=' relative items-start'>
            {
                (!hideIcon && !icon) && (
                    <AlertCircle className="h-5 w-5 shrink-0 " />
                )
            }
            {
                (!hideIcon && !!icon) && (
                    icon
                )
            }
            {
                title && (
                    <AlertTitle className='font-semibold'>
                        {title}
                    </AlertTitle>
                )
            }
            {
                description && (
                    <AlertDescription className='pr-5'

                        dangerouslySetInnerHTML={{
                            __html: description
                        }}
                    >
                    </AlertDescription>
                )
            }
            {
                children && (
                    <AlertDescription className='pr-5'>
                        {children}
                    </AlertDescription>
                )
            }
            <div className='absolute top-1 w-5 h-5 right-1 '>
                <XCircle onClick={closeTip} className=" absolute top-1 w-5 h-5 right-1 opacity-50 text-gray-500 cursor-pointer" />
            </div>
        </Alert>
    )
}
