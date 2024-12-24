import React, { useEffect, useRef, useState } from 'react';
import DraggableList from '../draggable-list';
import Button from "chat-list/components/button";
import { Paperclip } from "lucide-react";

import {
    Card,
    CardContent,
    // RadioGroup,
} from "chat-list/components/ui/card";
import { RadioGroup, RadioGroupItem } from '../ui/radio-group';
import { Label } from '../ui/label';
import { Textarea } from '../ui/textarea';
import { Presentation, generateCatalog, generatePage } from 'chat-list/tools/slide/create/generate_ppt_by_step_v3/util';
import { ISlideItem } from 'chat-list/types/api/slide';
import { getImageSizeByBatch, searchImage } from 'chat-list/utils/img';
import useChatState from 'chat-list/hook/useChatState';
import CardSlideRender from '../card-slide-render';
import { searchStore } from 'chat-list/utils/vertor';
import { chatByPrompt } from 'chat-list/service/message';
import { IChatResult } from 'chat-list/types/chat';
import FileSelector from 'chat-list/components/file-selector';
import { useTranslation } from 'react-i18next';
import FileList from 'chat-list/components/composer/Composer/FileList';
import { buildChatMessage } from 'chat-list/utils';
import { parseDocuments } from 'chat-list/utils/file';
import CatalogConfirm from 'chat-list/components/catalog-confirm';

interface Chapter {
    id: string;
    content: string;
    type?: 'list' | 'table' | 'chart';
}

interface ChapterManagerProps {
    catalog?: Presentation;
    addImages?: boolean;
    reference?: string;
    onConfirm?: (list: Chapter[]) => void;
    language?: string;
}

const ChapterManager: React.FC<ChapterManagerProps> = (props: ChapterManagerProps) => {
    const { catalog, onConfirm, reference, addImages = true, language } = props;

    return (
        <Card className="w-full ">
            {/* <CardTitle>Outline</CardTitle> */}
            <CardContent>
                <CatalogConfirm
                    catalog={catalog}
                    reference={reference}
                    addImages={addImages}
                    language={language}
                />
            </CardContent>
        </Card>
    );
};

export default ChapterManager;