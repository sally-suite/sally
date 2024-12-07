import React from 'react'
import BaseAction from './base-action';
import { ArrowLeftToLine } from 'lucide-react';
import { SelectedRange } from '../plugins/types';
import { insertText } from 'chat-list/utils/writing';
import { useTranslation } from 'react-i18next';
import { buildHtml } from 'chat-list/utils';

interface IReplaceActionProps {
    selectedRange: SelectedRange;
    text?: string;
    onSuccess?: () => void;
    type?: 'text' | 'html';
}


export default function ReplaceAction(props: IReplaceActionProps) {
    const { selectedRange, text = '', onSuccess, type = 'html' } = props;
    const { t } = useTranslation('side')

    const onReplace = async () => {
        let content = text;
        if (type == 'html') {
            content = await buildHtml(text, true)
        }
        await insertText(selectedRange, content, type);
        onSuccess?.();
    }
    return (
        <BaseAction icon={ArrowLeftToLine} tip={t("insert")} onClick={onReplace} />
    )
}
