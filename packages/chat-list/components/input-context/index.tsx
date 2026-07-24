import React from 'react';
import { X, Folder, FileText, MousePointerSquareDashed, Mail, TextCursorInput } from 'lucide-react';
import useChatState from 'chat-list/hook/useChatState';
import { DataContextItem } from 'chat-list/types/plugin';
import { cn } from 'chat-list/lib/utils';
import api from '@api/index';

/**
 * 根据 context type 返回对应的图标组件
 */
const ContextIcon = ({ type }: { type: string }) => {
    switch (type) {
        case 'project_folder':
            return <Folder height={14} width={14} className='text-gray-500 dark:text-slate-400 flex-shrink-0' />;
        case 'sheet_range':
            return <MousePointerSquareDashed height={14} width={14} className='text-gray-500 dark:text-slate-400 flex-shrink-0' />;
        case 'selected_text':
            return <TextCursorInput height={14} width={14} className='text-gray-500 dark:text-slate-400 flex-shrink-0' />;
        case 'email':
            return <Mail height={14} width={14} className='text-gray-500 dark:text-slate-400 flex-shrink-0' />;
        case 'file':
            return <FileText height={14} width={14} className='text-gray-500 dark:text-slate-400 flex-shrink-0' />;
        default:
            return <Folder height={14} width={14} className='text-gray-500 dark:text-slate-400 flex-shrink-0' />;
    }
};

/**
 * 从 DataContextItem 提取显示标签
 */
const getItemLabel = (item: DataContextItem): string => {
    if (typeof item.data === 'string') {
        return item.data;
    }
    if (item.data && typeof item.data === 'object') {
        // 针对常见类型提取关键字段作为显示标签
        switch (item.type) {
            case 'sheet_range':
                return item.data.activeRange || item.data.current || JSON.stringify(item.data);
            case 'file':
                return item.data.name || item.data.path || JSON.stringify(item.data);
        case 'selected_text':
        case 'email':
            return (item.data as string || '').slice(0, 50) + ((item.data as string || '').length > 50 ? '...' : '');
            case 'project_folder':
                return item.data.path || item.data || '';
            default:
                return JSON.stringify(item.data);
        }
    }
    return '';
};

/**
 * 获取单个 context item 的点击行为
 */
const getItemOnClick = (item: DataContextItem, currentProject: any) => {
    switch (item.type) {
        case 'project_folder': {
            const path = typeof item.data === 'string' ? item.data : item.data?.path;
            return () => {
                if (path) {
                    api.fileOpen({
                        projectId: currentProject?.id,
                        filePath: path,
                    });
                }
            };
        }
        case 'sheet_range': {
            // sheet 类型的点击留给外部通过回调处理
            return undefined;
        }
        default:
            return undefined;
    }
};

export default function InputContext() {
    const {
        dataContextItems,
        setDataContextItems,
        mergeDataContextItems,
        removeDataContextItemByType,
        removeDataContextItemByIndex,
        messages,
        currentProject,
    } = useChatState();

    // // 当切换项目时，先移除旧的 project_folder，再添加新的
    // React.useEffect(() => {
    //     // 先移除所有旧的 project_folder 上下文，防止重复
    //     removeDataContextItemByType?.('project_folder');

    //     // 若当前项目是本地项目且有路径，则添加新上下文
    //     if (currentProject && currentProject.storage === 'local' && currentProject.path) {
    //         const item = {
    //             type: 'project_folder' as const,
    //             data: { path: currentProject.path, name: currentProject.name },
    //             hint: `The user is working in this project directory: ${currentProject.path}. When reading/writing files, use paths relative to this directory.`
    //         };
    //         if (mergeDataContextItems) {
    //             mergeDataContextItems([item]);
    //         } else if (setDataContextItems) {
    //             setDataContextItems([item]);
    //         }
    //     }
    // }, [
    //     currentProject?.id,
    //     currentProject?.storage,
    //     currentProject?.path,
    //     currentProject?.name,
    // ]);

    // // 兼容旧的自动设置 dataContext 的逻辑（project folder）
    // // 当 messages 变为空（新对话）且当前没有 project_folder 时，补充添加
    // React.useEffect(() => {
    //     if (
    //         (messages?.length ?? 0) === 0
    //         && currentProject
    //         && currentProject.storage === 'local'
    //         && currentProject.path
    //         && !dataContextItems?.some(item => item.type === 'project_folder')
    //     ) {
    //         if (mergeDataContextItems) {
    //             mergeDataContextItems([{
    //                 type: 'project_folder',
    //                 data: { path: currentProject.path, name: currentProject.name },
    //                 hint: `The user is working in this project directory: ${currentProject.path}. When reading/writing files, use paths relative to this directory.`
    //             }]);
    //         } else if (setDataContextItems) {
    //             setDataContextItems([{
    //                 type: 'project_folder',
    //                 data: { path: currentProject.path, name: currentProject.name },
    //                 hint: `The user is working in this project directory: ${currentProject.path}. When reading/writing files, use paths relative to this directory.`
    //             }]);
    //         }
    //     }
    // }, [
    //     messages?.length
    // ]);

    const onDeselect = async () => {
        removeDataContextItemByType?.('project_folder');
        removeDataContextItemByType?.('sheet_range');
        removeDataContextItemByType?.('selected_text');
        removeDataContextItemByType?.('file');
    };

    const onDeselectItem = async (index: number) => {
        if (removeDataContextItemByIndex) {
            removeDataContextItemByIndex(index);
        }
    };

    if (!dataContextItems || dataContextItems.length === 0) {
        return null;
    }

    return (
        <div className='flex flex-row flex-wrap items-center gap-1 py-1 px-1 w-full text-sm bg-white dark:bg-black border-b dark:border-slate-800 rounded-t-sm'>
            {dataContextItems.map((item, index) => {
                const label = getItemLabel(item);
                const itemOnClick = getItemOnClick(item, currentProject);

                return (
                    <div
                        key={`${item.type}-${index}`}
                        className='flex flex-row items-center max-w-[120px] h-6 px-1 rounded-sm border border-gray-200 dark:border-slate-600 bg-gray-50 dark:bg-slate-800 flex-shrink-0'
                    >
                        <ContextIcon type={item.type} />
                        <div
                            className={cn(
                                'ml-1 text-gray-600 dark:text-slate-300 whitespace-nowrap overflow-hidden text-ellipsis text-xs',
                                itemOnClick ? 'cursor-pointer hover:underline' : ''
                            )}
                            onClick={itemOnClick as any}
                            title={label}
                        >
                            {label}
                        </div>
                        <span className='cursor-pointer ml-1 flex-shrink-0' onClick={() => onDeselectItem(index)}>
                            <X height={14} width={14} className='text-gray-400 dark:text-slate-500 hover:text-gray-600 dark:hover:text-slate-300' />
                        </span>
                    </div>
                );
            })}
        </div>
    );
}