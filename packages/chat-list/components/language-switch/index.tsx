import React from 'react'
import Tooltip from '../tooltip'
import { Globe } from 'lucide-react'
import { DropdownMenuCheckboxItemProps } from "@radix-ui/react-dropdown-menu"
import sheetApi from '@api/sheet'
import docApi from '@api/doc'

import { Button } from "chat-list/components/ui/button"
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "chat-list/components/ui/dropdown-menu"

type Checked = DropdownMenuCheckboxItemProps["checked"]

import { useTranslation, Trans } from 'react-i18next';
import { languages } from 'chat-list/locales/i18n'
import useChatState from 'chat-list/hook/useChatState'
export default function index() {
    const { platform, docType } = useChatState();
    const { t, i18n } = useTranslation();

    const onCheckChange = async (lng: string) => {
        i18n.changeLanguage(lng);

        if (platform === 'office' || platform == 'other') {
            window.location.reload();
        } else {
            if (docType === 'sheet') {
                await sheetApi.showSidePanel('sheet-chat', 'sheet')
            } else if (docType === 'doc') {
                await docApi.showSidePanel('doc-chat', 'doc')
            }
        }
    }

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Globe width={16} height={16} className="ml-2 cursor-pointer" />
                </DropdownMenuTrigger>
                <DropdownMenuContent >
                    {
                        Object.keys(languages).map((key) => {
                            return (
                                <DropdownMenuCheckboxItem
                                    checked={i18n.resolvedLanguage == key}
                                    key={key}
                                    onCheckedChange={onCheckChange.bind(null, key)}
                                >
                                    {
                                        (languages as any)[key].base.name || ''
                                    }
                                </DropdownMenuCheckboxItem>
                            )
                        })
                    }
                </DropdownMenuContent >
            </DropdownMenu>
        </>

    )
}
