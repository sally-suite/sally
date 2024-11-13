import { Heading, ImagePlus, ListEnd, Maximize2, Minimize2, Pen, PencilLine, SmilePlus, Sparkles, SpellCheck2, Star, Table, Wand2 } from 'lucide-react'
import DropdownMenu from '../../dropdown-menu'
import React from 'react'
import { text } from 'stream/consumers'

export default function menu() {
    const tools = [
        {
            value: 'optimize',
            text: 'Improve writing',
            tip: 'Optimize selected text',
            icon: Wand2
        },
        {
            value: 'contine_write',
            text: 'Contine writing',
            tip: 'Contine write selected text',
            icon: ListEnd
        },
        {
            value: 'make_longer',
            text: 'Expand',
            tip: 'Make selected text longer',
            icon: Maximize2
        },
        {
            value: 'make_shorter',
            text: 'Shorten',
            tip: 'Make selected text shorter',
            icon: Minimize2
        },
        {
            value: 'change_tone',
            text: 'Change tone',
            tip: 'Change tone',
            icon: Star
        },
        {
            value: 'make_titles',
            text: 'Make titles',
            tip: 'Make titles for document',
            icon: Heading
        },
        {
            value: 'summarize',
            text: 'Summarize',
            tip: 'Summarize selected text',
            icon: Pen
        },
        {
            value: 'grammar',
            text: 'Fix spelling and grammar',
            tip: 'Fix spelling and grammar',
            icon: SpellCheck2
        },
        {
            value: 'visualize_as_table',
            text: 'Visualize as Table',
            tip: 'Visualize as Table',
            icon: Table
        },
        {
            value: 'emoji',
            text: "Emoji",
            tip: 'Add emoji to selected text',
            icon: SmilePlus
        },
        {
            value: 'search_image',
            text: 'Search images',
            tip: 'Search images for selected text',
            icon: ImagePlus
        },
        {
            value: 'generate_image',
            text: 'Generate images',
            tip: 'Generate images for selected text',
            icon: Sparkles
        }
    ]
    return (
        <DropdownMenu options={tools}>
            <div>
                <PencilLine height={16} width={16} />
            </div>
        </DropdownMenu>
    )
}
