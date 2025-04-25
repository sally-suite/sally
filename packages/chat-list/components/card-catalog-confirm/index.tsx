import React, { } from 'react';

import {
    Card,
    CardContent,
    // RadioGroup,
} from "chat-list/components/ui/card";
import { Presentation } from 'chat-list/tools/slide/create/generate_ppt_by_step_v3/util';
import CatalogConfirm from 'chat-list/components/catalog-confirm';

interface ChapterManagerProps {
    catalog?: Presentation;
    addImages?: boolean;
    reference?: string;
    language?: string;
}

const ChapterManager: React.FC<ChapterManagerProps> = (props: ChapterManagerProps) => {
    const { catalog, reference, addImages = true, language } = props;

    return (
        <Card className="w-full ">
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