import React from 'react';
import { ChevronLeft } from 'lucide-react';
import { cn } from 'chat-list/lib/utils';

interface HeaderProps {
    title: string;
    onBack?: () => void;
    className?: string;
}

const Header: React.FC<HeaderProps> = ({ title, onBack, className }) => {
    return (
        <header className={cn([" bg-primary p-1 text-white flex items-center justify-between", className])}>
            {
                onBack && (
                    <div>
                        <ChevronLeft className="text-2xl" onClick={onBack} style={{ cursor: 'pointer' }}>
                        </ChevronLeft >
                    </div>
                )

            }
            <div className='flex-1 flex flex-row items-center justify-center'>
                {/* 导航标题 */}
                <span className=" text-base ">{title}</span>
            </div>
            <div>
                {/* 其他导航元素 */}
            </div>
        </header>
    );
};

export default Header;
