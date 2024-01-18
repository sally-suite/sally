import React from 'react';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from "chat-list/components/ui/tooltip"

export interface ITooltipProps {
    tip: string | React.ReactNode;
    children: React.ReactNode;
    className?: string;
}

export const TooltipComponent = (props: ITooltipProps) => {
    const { tip, children, className } = props;
    return (
        <Tooltip>
            <TooltipTrigger className={className}>
                {children}
            </TooltipTrigger>
            <TooltipContent>
                {tip}
            </TooltipContent>
        </Tooltip>
    );
}

export default TooltipComponent;