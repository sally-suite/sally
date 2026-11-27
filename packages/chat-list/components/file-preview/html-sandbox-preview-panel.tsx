import React, { useEffect, useState } from 'react';
import PreviewFilumoChrome from './preview-filumo-chrome';
import type { PreviewToolbarAction } from './preview-toolbar-types';

/** 聊天附件 / 无项目路径的 HTML：sandbox srcdoc（不走 File Viewer / workspace）。 */
export default function HtmlSandboxPreviewPanel({
    file,
    fileName,
    toolbarActions,
}: {
    file: File;
    fileName?: string;
    toolbarActions: PreviewToolbarAction[];
}) {
    const [srcdoc, setSrcdoc] = useState<string>('');
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        setSrcdoc('');
        setError(null);
        file
            .text()
            .then((text) => {
                if (!cancelled) setSrcdoc(text);
            })
            .catch((err) => {
                if (!cancelled) setError(String(err?.message || err));
            });
        return () => {
            cancelled = true;
        };
    }, [file]);

    return (
        <div className="filumo-preview-host flex flex-col h-full min-h-0">
            <PreviewFilumoChrome fileName={fileName || file.name} toolbarActions={toolbarActions} />
            <div className="flex-1 min-h-0 relative">
                {error ? (
                    <div className="flex items-center justify-center h-full text-sm text-red-400 px-4 text-center">
                        {error}
                    </div>
                ) : !srcdoc ? (
                    <div className="flex items-center justify-center h-full text-sm text-gray-400">
                        Loading...
                    </div>
                ) : (
                    <iframe
                        title={fileName || file.name}
                        sandbox="allow-scripts"
                        srcDoc={srcdoc}
                        className="absolute inset-0 w-full h-full border-0 bg-white"
                    />
                )}
            </div>
        </div>
    );
}