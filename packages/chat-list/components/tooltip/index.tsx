import React from 'react';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from "chat-list/components/ui/tooltip"

export interface ITooltipProps {
    tip: string | React.ReactNode;
    children: React.ReactNode;
}

export const TooltipComponent = (props: ITooltipProps) => {
    const { tip, children } = props;
    return (
        <Tooltip>
            <TooltipTrigger>
                {children}
            </TooltipTrigger>
            <TooltipContent>
                {tip}
            </TooltipContent>
        </Tooltip>
    );
}

export default TooltipComponent;