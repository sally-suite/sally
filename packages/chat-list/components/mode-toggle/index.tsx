import { Moon, Sun } from "lucide-react"
import React from 'react'
import { Button } from "chat-list/components/ui/button"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "chat-list/components/ui/dropdown-menu"
import { useTheme } from "chat-list/components/theme-provider"

export function ModeToggle() {
    const { setTheme, theme } = useTheme()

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
                                 dark:text-slate-200"
                    />
                )
            }
        </div>
    )
}