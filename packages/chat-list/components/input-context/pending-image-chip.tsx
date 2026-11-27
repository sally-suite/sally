import React from 'react';
import { X, Plus, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface IPendingImageChipProps {
    onAdd: () => Promise<void>;
    onCancel: () => void;
}

/**
 * 待添加图片 chip（不进 store，局部状态）：
 * [＋] Add image（文字可点击，hover 提示把图片添加到上下文） [✕]
 * 点击文字 → 提取当前选区图片到虚拟文件 → 入 store 变为已添加 chip
 */
export default function PendingImageChip({ onAdd, onCancel }: IPendingImageChipProps) {
    const { t } = useTranslation('base');
    const [loading, setLoading] = React.useState(false);
    const [error, setError] = React.useState('');

    const handleAdd = async () => {
        if (loading) return;
        setLoading(true);
        setError('');
        try {
            await onAdd();
        } catch (e: any) {
            setError(e?.message || String(e));
            setTimeout(() => setError(''), 5000);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div
            className='flex flex-row items-center max-w-[160px] h-6 px-1 rounded-sm border border-gray-200 dark:border-border bg-gray-50 dark:bg-secondary flex-shrink-0'
            onFocus={(e) => e.stopPropagation()}
        >
            {loading
                ? <Loader2 height={14} width={14} className='text-gray-400 dark:text-muted-foreground animate-spin' />
                : <Plus height={14} width={14} className='text-gray-500 dark:text-muted-foreground flex-shrink-0' />}
            <div
                className='ml-1 text-gray-600 dark:text-foreground whitespace-nowrap overflow-hidden text-ellipsis text-xs cursor-pointer hover:underline'
                title={error || t('common.add_image_tip', 'Add the selected image to context')}
                onClick={handleAdd}
            >
                {t('common.add_image', 'Add Image')}
            </div>
            <span className='cursor-pointer ml-1 flex-shrink-0' onClick={onCancel}>
                <X height={14} width={14} className='text-gray-400 dark:text-muted-foreground hover:text-gray-600 dark:hover:text-foreground' />
            </span>
        </div>
    );
}
