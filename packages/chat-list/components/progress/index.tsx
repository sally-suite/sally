import React from 'react';

interface IProgressBarProps {
    percentage: number;
}

const ProgressBar = ({ percentage }: IProgressBarProps) => {
    return (
        <div className="h-1 w-full bg-gray-300  rounded-md overflow-hidden">
            <div
                className="h-full bg-primary transition-all"
                style={{ width: `${percentage}%` }}
            ></div>
        </div>
    );
};

export default ProgressBar;
