import React, { useState, useCallback } from 'react';
import { ZoomIn, ZoomOut, RotateCw, ImageIcon } from 'lucide-react';
import type { PreviewFile } from '../types';

interface ImageRendererProps {
    file: PreviewFile;
}

const MIN_SCALE = 0.25;
const MAX_SCALE = 4;
const SCALE_STEP = 0.25;

/**
 * ImageRenderer - 图片文件预览渲染器
 *
 * 支持常见图片格式：.png, .jpg, .jpeg, .gif, .bmp, .webp, .svg, .ico
 * 提供缩放、旋转、原始尺寸查看功能
 */
const ImageRenderer: React.FC<ImageRendererProps> = ({ file }) => {
    const [scale, setScale] = useState(1);
    const [rotation, setRotation] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const zoomIn = useCallback(() => {
        setScale((s) => Math.min(MAX_SCALE, s + SCALE_STEP));
    }, []);

    const zoomOut = useCallback(() => {
        setScale((s) => Math.max(MIN_SCALE, s - SCALE_STEP));
    }, []);

    const resetZoom = useCallback(() => {
        setScale(1);
        setRotation(0);
    }, []);

    const rotate = useCallback(() => {
        setRotation((r) => (r + 90) % 360);
    }, []);

    if (!file.blobUrl) {
        return (
            <div className="flex items-center justify-center h-full text-gray-400 dark:text-muted-foreground text-sm">
                暂无内容
            </div>
        );
    }

    return (
        <div className="h-full flex flex-col">
            {/* 工具栏 */}
            <div className="flex items-center justify-center gap-3 px-4 py-2 border-b shrink-0 bg-gray-50 dark:bg-[#252526] border-gray-200 dark:border-[#3c3c3c] text-gray-600 dark:text-foreground">
                <button
                    onClick={zoomOut}
                    disabled={scale <= MIN_SCALE}
                    className="p-1 rounded transition-colors hover:bg-gray-200 dark:hover:bg-accent disabled:opacity-30 disabled:cursor-not-allowed"
                    title="缩小"
                >
                    <ZoomOut className="w-4 h-4" />
                </button>

                <button
                    onClick={resetZoom}
                    className="text-xs min-w-[50px] text-center select-none hover:text-primary transition-colors"
                    title="重置缩放"
                >
                    {Math.round(scale * 100)}%
                </button>

                <button
                    onClick={zoomIn}
                    disabled={scale >= MAX_SCALE}
                    className="p-1 rounded transition-colors hover:bg-gray-200 dark:hover:bg-accent disabled:opacity-30 disabled:cursor-not-allowed"
                    title="放大"
                >
                    <ZoomIn className="w-4 h-4" />
                </button>

                <div className="w-px h-4 bg-gray-300 dark:bg-muted" />

                <button
                    onClick={rotate}
                    className="p-1 rounded transition-colors hover:bg-gray-200 dark:hover:bg-accent"
                    title="旋转 90°"
                >
                    <RotateCw className="w-4 h-4" />
                </button>

                <div className="flex-1" />

                <span className="text-[10px] text-gray-400 dark:text-muted-foreground select-none">
                    {file.name}
                </span>
            </div>

            {/* 图片展示区域 */}
            <div className="flex-1 overflow-auto flex items-center justify-center bg-[#f5f5f5] dark:bg-[#1e1e1e] p-4">
                {loading && (
                    <div className="flex items-center gap-2 text-gray-400 dark:text-muted-foreground text-sm">
                        <ImageIcon className="h-5 w-5 animate-pulse" />
                        <span>加载中...</span>
                    </div>
                )}

                {error && (
                    <div className="flex flex-col items-center gap-2 text-red-400 text-sm">
                        <ImageIcon className="h-10 w-10 opacity-50" />
                        <span>{error}</span>
                    </div>
                )}

                <img
                    src={file.blobUrl}
                    alt={file.name}
                    onLoad={() => setLoading(false)}
                    onError={() => {
                        setLoading(false);
                        setError('图片加载失败');
                    }}
                    style={{
                        transform: `scale(${scale}) rotate(${rotation}deg)`,
                        maxWidth: loading || error ? 0 : '100%',
                        maxHeight: loading || error ? 0 : '100%',
                        objectFit: 'contain',
                        display: loading || error ? 'none' : 'block',
                        transition: 'transform 0.2s ease',
                    }}
                    className="rounded-md shadow-sm"
                    draggable={false}
                />
            </div>
        </div>
    );
};

export default ImageRenderer;