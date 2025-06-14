import * as React from "react"
import { ToggleGroup, ToggleGroupItem } from "chat-list/components/ui/toggle-group"

interface IndentUnitToggleProps {
    value: "char" | "pt"
    onChange: (value: "char" | "pt") => void
}

export default function IndentUnitToggle({ value, onChange }: IndentUnitToggleProps) {
    return (
        <ToggleGroup
            type="single"
            value={value}
            onValueChange={(val) => {
                if (val === "char" || val === "pt") {
                    onChange(val)
                }
            }}
        >
            <ToggleGroupItem value="char" className="h-6" aria-label="Character unit">
                char
            </ToggleGroupItem>
            <ToggleGroupItem value="pt" className="h-6" aria-label="Point unit">
                pt
            </ToggleGroupItem>
        </ToggleGroup>
    )
}
