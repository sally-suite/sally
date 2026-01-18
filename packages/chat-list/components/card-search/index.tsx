import React, { useState } from 'react';
import { SearchResult } from 'chat-list/types/search';

interface ICardFormulaInfoProps {
    results: SearchResult[]
}

export default function CardSearch(props: ICardFormulaInfoProps) {
    const { results } = props;
    const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

    // Extract domain from URL for favicon
    const getDomain = (url: string): string => {
        try {
            const urlObj = new URL(url);
            return urlObj.hostname;
        } catch {
            return '';
        }
    };

    // Get favicon URL using Google's favicon service
    const getFaviconUrl = (domain: string) =>
        `https://${domain}/favicon.ico`;

    const handleToggle = (index: number) => {
        setExpandedIndex(expandedIndex === index ? null : index);
    };

    return (
        <div className="pt-4 w-full overflow-auto">
            {/* Horizontal icon row */}
            <div className="flex flex-wrap gap-2 mb-2">
                {results.map((result, index) => {
                    const domain = getDomain(result.url);
                    const faviconUrl = getFaviconUrl(domain);
                    const isExpanded = expandedIndex === index;

                    return (
                        <div key={index} className="relative">
                            <button
                                onClick={() => handleToggle(index)}
                                className={`w-12 h-12 rounded-full border-2 transition-all duration-200 hover:scale-110 flex items-center justify-center overflow-hidden ${isExpanded
                                    ? 'border-blue-500 ring-2 ring-blue-200'
                                    : 'border-gray-300 hover:border-gray-400'
                                    }`}
                                title={domain || result.title}
                            >
                                <img
                                    src={faviconUrl}
                                    alt={domain || result.title}
                                    className="w-full h-full object-cover"
                                    onError={(e) => {
                                        // Fallback: show first letter if favicon fails
                                        (e.target as HTMLImageElement).style.display = 'none';
                                    }}
                                />
                                {!faviconUrl && (
                                    <span className="text-xs font-bold text-gray-600">
                                        {(domain || result.title || '?')[0].toUpperCase()}
                                    </span>
                                )}
                            </button>
                            {isExpanded && (
                                <div className="absolute -bottom-1 left-1/2 transform -translate-x-1/2">
                                    <div className="w-0 h-0 border-l-[6px] border-r-[6px] border-t-[8px] border-transparent border-t-blue-500"></div>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Expanded content area */}
            {expandedIndex !== null && (
                <div className="mt-6 p-4 bg-gray-50 rounded-lg border border-gray-200 animate-in slide-in-from-top-2 duration-200">
                    <a
                        target='_blank'
                        href={results[expandedIndex].url}
                        rel="noreferrer"
                        className="block"
                    >
                        <div className="flex items-start gap-2">
                            <div className="w-10 h-10 rounded-full border-2 border-gray-300 flex-shrink-0 overflow-hidden flex items-center justify-center bg-white">
                                <img
                                    src={getFaviconUrl(getDomain(results[expandedIndex].url))}
                                    alt={getDomain(results[expandedIndex].url)}
                                    className="w-full h-full object-cover"
                                    onError={(e) => {
                                        (e.target as HTMLImageElement).style.display = 'none';
                                    }}
                                />
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="font-bold text-gray-900 mb-1 hover:text-blue-600 transition-colors">
                                    {results[expandedIndex].title || getDomain(results[expandedIndex].url)}
                                </div>
                                <div className="text-sm text-gray-600 line-clamp-3">
                                    {results[expandedIndex].snippet || results[expandedIndex].content}
                                </div>
                                {/* <div className="mt-2 text-xs text-gray-400 truncate">
                                    {results[expandedIndex].url}
                                </div> */}
                            </div>
                        </div>
                    </a>
                </div>
            )}
        </div>
    );
}