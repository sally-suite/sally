"use client"

import * as React from "react"
import { KeyRound, Loader2, Settings } from 'lucide-react';
import Icon from '../icon';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "chat-list/components/ui/dropdown-menu"
import LicenseSetting from 'chat-list/components/license-setting'
import { useState } from "react";
export default function SettingMenu() {
    const [open, setOpen] = useState<any>({})
    const toggle = (key: string) => {
        setOpen({ ...open, [key]: !open[key] })
    }
    const close = (key: string) => {
        setOpen({ ...open, [key]: false })
    }
    const openAll = () => {
        setOpen({ ...open, ...open })
    }
    const closeAll = () => {
        setOpen({ ...open, ...open })
    }
    const handleClick = () => {
        // setOpen({ ...open, [key]: !open[key] })
    }
    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Settings className="cursor-pointer h-4 w-4  ml-1" variant="outline"></Settings>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="top" className=" w-36">
                    {/* <DropdownMenuLabel>Setting</DropdownMenuLabel> */}
                    {/* <DropdownMenuSeparator /> */}
                    <DropdownMenuItem>
                        <Icon name="openai" className="mr-2 h-4 w-4" style={{
                            height: 16,
                            width: 16
                        }} />
                        <span>OpenAI Key</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem >
                        <KeyRound className="mr-2 h-4 w-4" />
                        <span onClick={toggle.bind(null, 'licnese')}>License</span>
                        {/* <LicenseSetting /> */}
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            {
                open.licnese && (
                    <LicenseSetting open={open.licnese} onClose={toggle.bind(null, 'licnese')} />
                )
            }
        </>

    )
}
