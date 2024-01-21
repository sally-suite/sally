import React from 'react';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from "chat-list/components/ui/tooltip"

export interface ITooltipProps {
    tip: string | React.ReactNode;
    children?: React.ReactNode;
    className?: string;
    onClick?: () => void;
}

export const TooltipComponent = (props: ITooltipProps) => {
    const { tip, children, className, onClick } = props;
    return (
        <Tooltip>
            <TooltipTrigger className={className} onClick={onClick}>
                {children}
            </TooltipTrigger>
            <TooltipContent>
                {tip}
            </TooltipContent>
        </Tooltip>
    );
}

export default TooltipComponent;