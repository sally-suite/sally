import React from 'react'
import BaseAction from './base-action';
import { ArrowLeftToLine } from 'lucide-react';
import { SelectedRange } from '../plugins/types';
import { insertText } from 'chat-list/utils/writing';
import { useTranslation } from 'react-i18next';

interface IReplaceActionProps {
    selectedRange: SelectedRange;
    text?: string;
}


export default function ReplaceAction(props: IReplaceActionProps) {
    const { selectedRange, text = '' } = props;
    const { t } = useTranslation('side')

    const onReplace = async () => {
        await insertText(selectedRange, text);
    }
    return (
        <BaseAction icon={ArrowLeftToLine} tip={t("insert")} onClick={onReplace} />
    )
}
