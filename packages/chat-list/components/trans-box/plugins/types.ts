import { LucideIcon } from "lucide-react";


export interface IPluginComponentProps {
    selectedText?: string;
    selectedRange?: SelectedRange;
    className?: string;
}
export interface IPagePlugin {
    id: string;
    name: string;
    icon: LucideIcon | React.FC<IPluginComponentProps>;
    shortcut?: string;
    component?: React.FC<IPluginComponentProps>;
    // 窗口宽度
    width?: number;
}

export type SelectedRange = Range | { element: HTMLElement, start: number, end: number }