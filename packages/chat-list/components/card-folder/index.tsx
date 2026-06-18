import React, { useRef, useImperativeHandle, forwardRef } from 'react';
import {
    Card,
    CardContent,
    CardTitle,
    // RadioGroup,
} from "chat-list/components/ui/card";
import Folder from '../code-editor/Folder';
import { useTranslation } from 'react-i18next';
import { RefreshCw } from 'lucide-react';

interface IFolderRef {
    refresh: () => Promise<void>;
}

interface ICardFilterProps {
    folders: string[];
    expand?: boolean;
}

export const FolderList = forwardRef<IFolderRef, { folders: string[]; expand?: boolean }>(function FolderList(
    { folders, expand },
    ref
) {
    const folderRefs = useRef<Record<string, IFolderRef | null>>({});

    useImperativeHandle(ref, () => ({
        refresh: async () => {
            await Promise.all(
                Object.values(folderRefs.current).map((r) => r?.refresh?.())
            );
        },
    }));

    return (
        <div className="flex flex-col flex-1 shrink-0 overflow-auto border-gray-300">
            {
                folders.map((path) => {
                    return (
                        <Folder
                            key={path}
                            ref={(r) => { folderRefs.current[path] = r as IFolderRef | null; }}
                            folder={path}
                            folderName={path.substring(1)}
                            expand={expand}
                        />
                    );
                })
            }
        </div>
    );
});

export default function CardFolder(props: ICardFilterProps) {
    const { folders = [], expand = false } = props;
    const { t } = useTranslation(['coder']);
    const folderListRef = useRef<IFolderRef>(null);

    const handleRefresh = () => {
        folderListRef.current?.refresh();
    };

    return (
        <Card className="w-full">
            <CardTitle className="flex flex-row items-center justify-between">
                <span>{t('folder', 'Folder')}</span>
                <RefreshCw
                    size={16}
                    className="cursor-pointer text-gray-500 hover:text-gray-700"
                    onClick={handleRefresh}
                />
            </CardTitle>
            <CardContent className="flex flex-row flex-wrap justify-center">
                <FolderList ref={folderListRef} folders={folders} expand={expand} />
            </CardContent>
        </Card>
    );
}
