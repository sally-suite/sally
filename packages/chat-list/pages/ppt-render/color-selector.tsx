import React, { useState } from 'react'

const pptThemeColors = [
    { name: 'Primary 1', color: '#4472C4', type: 'primary' },
    { name: 'Primary 2', color: '#5B9BD5', type: 'primary' },
    { name: 'Accent 1', color: '#ED7D31', type: 'accent' },
    { name: 'Accent 2', color: '#FFC000', type: 'accent' },
    { name: 'Accent 3', color: '#70AD47', type: 'accent' },
    { name: 'Accent 4', color: '#7030A0', type: 'accent' },
    { name: 'Dark Gray', color: '#404040', type: 'neutral' },
    { name: 'Light Gray', color: '#BFBFBF', type: 'neutral' },
]

export default function Component() {
    const [selectedColor, setSelectedColor] = useState('')

    return (
        <div className="p-2 bg-white rounded-lg shadow-md">
            {/* <h2 className="text-2xl font-bold mb-4 text-gray-800">PPT Theme Colors</h2> */}
            <div className="overflow-x-auto">
                <div className="flex space-x-4 p-4">
                    {pptThemeColors.map((theme) => (
                        <div
                            key={theme.name}
                            className="flex flex-col items-center"
                        >
                            <div
                                className={`w-16 h-16 rounded-md cursor-pointer transition-all duration-300 ease-in-out transform hover:scale-105 ${selectedColor === theme.name ? 'ring-4 ring-offset-2 ring-blue-300' : ''
                                    }`}
                                style={{ backgroundColor: theme.color }}
                                onClick={() => setSelectedColor(theme.name)}
                            ></div>
                            <p className="mt-2 text-xs font-medium text-gray-700 text-center">{theme.name}</p>
                            <p className="text-xs text-gray-500">{theme.color}</p>
                        </div>
                    ))}
                </div>
            </div>
            {/* {selectedColor && (
                <div className="mt-6 p-4 bg-gray-100 rounded-md">
                    <p className="text-gray-700">
                        Selected color: <span className="font-semibold">{selectedColor}</span>
                    </p>
                    <p className="text-gray-600 text-sm mt-1">
                        Hex: {pptThemeColors.find(c => c.name === selectedColor)?.color}
                    </p>
                </div>
            )} */}
        </div>
    )
}