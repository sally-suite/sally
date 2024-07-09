import { LucideIcon } from "lucide-react";


export interface IPluginComponentProps {
    selectedText: string;
    className?: string;
    onClose: () => void;
}
export interface IPagePlugin {
    id: string;
    name: string;
    icon: LucideIcon | React.FC<IPluginComponentProps>;
    shortcut?: string;
    component?: React.FC<IPluginComponentProps>;
}