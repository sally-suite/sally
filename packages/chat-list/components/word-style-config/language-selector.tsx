import { languages } from 'chat-list/locales/i18n'
import * as React from "react"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "chat-list/components/ui/select"

// 语言数据接口
interface Language {
    base: {
        name: string
    }
}

interface Languages {
    [key: string]: Language
}


interface LanguageSelectorProps {
    onLanguageChange?: (languageKey: string) => void
    defaultValue?: string
    className?: string
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
    onLanguageChange,
    defaultValue = "en",
    className = ""
}) => {
    const [selectedLanguage, setSelectedLanguage] = React.useState(defaultValue)

    const handleValueChange = (value: string) => {
        setSelectedLanguage(value)
        onLanguageChange?.(value)
    }

    return (
        <div className={`max-w-[180px] ${className}`}>
            <Select value={selectedLanguage} onValueChange={handleValueChange}>
                <SelectTrigger className="w-full">
                    <SelectValue placeholder="选择语言" />
                </SelectTrigger>
                <SelectContent>
                    {Object.entries(languages).map(([key, language]) => (
                        <SelectItem key={key} value={key}>
                            <div className="flex items-center gap-2">
                                <span className='whitespace-nowrap overflow-hidden text-ellipsis'>{language.base.name}</span>
                                <span className="text-xs text-muted-foreground">({key})</span>
                            </div>
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    )
}

export default LanguageSelector;
