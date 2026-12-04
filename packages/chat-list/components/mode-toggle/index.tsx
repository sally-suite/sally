import { Moon, Sun } from "lucide-react"
import React from 'react'
import { useTheme } from "chat-list/components/theme-provider"
import { useSiteConfig } from "chat-list/store/siteConfig"

export function ModeToggle() {
    const { setTheme, theme } = useTheme()
    const { siteConfig } = useSiteConfig();

    if (!siteConfig.enableDark) {
        return null;
    }

    return (
        <div className="group w-auto border-none px-1 py-3 cursor-pointer hover:text-primary transition-colors">
            {
                theme == 'dark' && (
                    <Sun
                        height={18}
                        width={18}
                        onClick={() => setTheme('light')}
                        className="text-yellow-400 transition-all duration-300 
                                 hover:rotate-90 hover:scale-110 
                                 drop-shadow-[0_0_8px_rgba(250,204,21,0.5)]
                                 dark:text-yellow-300"
                    />
                )
            }
            {
                theme != 'dark' && (
                    <Moon
                        height={18}
                        width={18}
                        onClick={() => setTheme('dark')}
                        className="text-slate-700 transition-all duration-300 
                                 hover:scale-110 hover:-rotate-12
                                 dark:text-foreground"
                    />
                )
            }
        </div>
    )
}