import React from 'react';
import {
    Card,
    CardContent,
    CardTitle,
    // RadioGroup,
} from "chat-list/components/ui/card";
import Folder from '../code-editor/Folder';
import { useTranslation } from 'react-i18next';

interface ICardFilterProps {
    folders: string[];
}

export const FolderList = ({ folders }: { folders: string[] }) => {
    return (
        <div className="flex flex-col flex-1 shrink-0 overflow-auto  border-gray-300">
            {
                folders.map((path) => {
                    return (
                        <Folder key={path} folder={path} folderName={path.substring(1)} />
                    )
                })
            }
        </div>
    )
}

export default function CardFilter(props: ICardFilterProps) {
    const { folders = [] } = props;
    const { t } = useTranslation(['coder']);

    return (
        <Card className="w-full">
            <CardTitle> {t('folder', 'Folder')}</CardTitle>
            <CardContent className=" flex flex-row flex-wrap justify-center">
                <FolderList folders={folders} />
            </CardContent>
        </Card>
    )
}
