import { LucideIcon } from 'lucide-react';
import React, { useState, useRef, useEffect } from 'react';

interface Option {
    value: string;
    text: string;
    icon?: LucideIcon
}

interface DropdownMenuProps {
    options: Option[];
    onChange: (value: string) => void;
    children: React.ReactNode;  // 允许传入自定义触发元素
}

const DropdownMenu: React.FC<DropdownMenuProps> = ({ options, onChange, children }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [menuPosition, setMenuPosition] = useState({ top: '100%', left: 0 });
    const buttonRef = useRef<HTMLDivElement | null>(null);
    const menuRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!isOpen || !buttonRef.current || !menuRef.current) return;

        const handlePosition = () => {
            const buttonRect = buttonRef.current.getBoundingClientRect();
            const menuRect = menuRef.current.getBoundingClientRect();

            let top = '100%';
            let left = - menuRect.width / 2

            if (buttonRect.bottom + menuRect.height > window.innerHeight) {
                top = `-${menuRect.height}px`; // 向上弹出
            }

            if (buttonRect.left + menuRect.width > window.innerWidth) {
                left = window.innerWidth - buttonRect.right - menuRect.width; // 左侧对齐
            }

            setMenuPosition({ top, left });
        };

        handlePosition();
        window.addEventListener('resize', handlePosition);
        return () => window.removeEventListener('resize', handlePosition);
    }, [isOpen]);

    const toggleMenu = () => setIsOpen(!isOpen);

    const handleItemClick = (value: string) => {
        onChange(value);
        setIsOpen(false);
    };

    return (
        <div className="relative inline-block text-left">
            {/* 自定义触发器 */}
            <div ref={buttonRef} onMouseEnter={toggleMenu}>
                {children} {/* 允许传入任意元素 */}
            </div>
            {isOpen && (
                <div
                    ref={menuRef}
                    style={{ top: menuPosition.top, left: menuPosition.left }}
                    className="absolute z-10 mt-2 w-56 origin-top-right rounded-md shadow-lg bg-white ring-1 ring-black ring-opacity-5 focus:outline-none animate-slide-down"
                    onMouseLeave={toggleMenu}
                >
                    <div className="py-1">
                        {options.map((item) => {
                            if (item.icon) {
                                return (
                                    <a
                                        key={item.value}
                                        href="#"
                                        onClick={() => handleItemClick(item.value)}
                                        className="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 whitespace-nowrap"
                                    >
                                        <item.icon width={16} height={16} className="mr-2" />
                                        {item.text}
                                    </a>
                                )
                            }
                            return (
                                <a
                                    key={item.value}
                                    href="#"
                                    onClick={() => handleItemClick(item.value)}
                                    className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 whitespace-nowrap"
                                >
                                    {item.text}
                                </a>
                            )
                        })}
                    </div>
                </div>
            )}
        </div>
    );
};

export default DropdownMenu;
