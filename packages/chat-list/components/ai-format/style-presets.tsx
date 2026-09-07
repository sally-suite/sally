"use client"

import React from "react"

import { Card } from "chat-list/components/ui/card"
import { ScrollArea } from "chat-list/components/ui/scroll-area"
import { Button } from "chat-list/components/ui/button"
import { Settings } from "lucide-react"
import type { PresetConfig } from "./lib/types"

interface StylePresetsProps {
  activePreset: string
  setActivePreset: (preset: string) => void
  onSettingsClick: (presetId: string) => void
  presets: PresetConfig[]
  // 是否允许编辑样式，默认允许；后端配置的样式不允许编辑
  editable?: boolean
}

export function StylePresets({ activePreset, setActivePreset, onSettingsClick, presets, editable = true }: StylePresetsProps) {
  const handleSettingsClick = (presetId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    onSettingsClick(presetId)
  }

  return (
    <ScrollArea className="h-[180px] pr-3">
      <div className="space-y-2">
        {presets.map((preset) => (
          <Card
            key={preset.id}
            className={`p-3 cursor-pointer transition-all ${activePreset === preset.id ? "border-primary bg-primary/5" : "hover:bg-gray-50"
              }`}
            onClick={() => setActivePreset(preset.id)}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-medium">{preset.name}</h3>
                <p className="text-xs text-gray-500">{preset.description}</p>
              </div>
              <div className="flex items-center gap-2">
                {activePreset === preset.id && <div className="w-3 h-3 rounded-full bg-primary"></div>}
                {editable && <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={(e) => handleSettingsClick(preset.id, e)}
                >
                  <Settings className="h-4 w-4" />
                </Button>}
              </div>
            </div>
          </Card>
        ))}
      </div>
    </ScrollArea>
  )
}
