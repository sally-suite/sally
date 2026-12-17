import React, { useState } from 'react';
import { Globe, Globe2 } from 'lucide-react';

import sheetApi from '@api/sheet';
import docApi from '@api/doc';
import slideApi from '@api/slide';

import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuTrigger,
} from "chat-list/components/ui/dropdown-menu";


import { useTranslation } from 'react-i18next';
import { languages } from 'chat-list/locales/i18n';
import { chatActions } from 'chat-list/store/chat-adapter';
import { useSiteConfig } from 'chat-list/store/siteConfig';
import { cn } from 'chat-list/lib/utils';
export default function LanguageSwitch({ className = '' }) {
    const platform = chatActions.platform;
    const docType = chatActions.docType;
    const { siteConfig } = useSiteConfig();

    const { t, i18n } = useTranslation();

    // When the site config does not restrict languages (empty → default) we show
    // every bundled language. Otherwise only the configured codes are offered,
    // further limited to those that actually exist in the language pack.
    const supportedLanguages = siteConfig.supportedLanguages ?? [];
    const availableLanguages =
        supportedLanguages.length > 0
            ? Object.keys(languages).filter((key) => supportedLanguages.includes(key))
            : Object.keys(languages);
    const onCheckChange = async (lng: string) => {
        i18n.changeLanguage(lng);
        if (platform === 'google') {
            if (docType === 'sheet') {
                // console.log('showSidePanel', docType)
                await sheetApi.showSidePanel('sheet-chat', 'sheet');
            } else if (docType === 'doc') {
                // console.log('showSidePanel', docType)
                await docApi.showSidePanel('doc-chat', 'doc');
            } else if (docType === 'slide') {
                // console.log('showSidePanel', docType)
                await slideApi.showSidePanel('slide-chat', 'doc');
            } else if (docType === 'chat') {
                // console.log('showSidePanel', docType)
                window.location.reload();
            }
        } else {
            window.location.reload();
        }
    };
    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Globe2 width={16} height={16} className={cn("ml-2 cursor-pointer text-gray-500", className)} />
                </DropdownMenuTrigger>
                <DropdownMenuContent >
                    {
                        availableLanguages.map((key) => {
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
                            );
                        })
                    }
                </DropdownMenuContent >
            </DropdownMenu>
        </>

    );
}
