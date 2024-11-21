import React, { useRef } from 'react'
import BaseAction from './base-action';
import { Replace } from 'lucide-react';
import { SelectedRange } from '../plugins/types';
import { replaceText } from 'chat-list/utils/writing';
import { useTranslation } from 'react-i18next';

interface IReplaceActionProps {
    selectedRange: SelectedRange;
    text?: string;
    type?: 'text' | 'html';
    onSuccess?: () => void;
}


export default function ReplaceAction(props: IReplaceActionProps) {
    const { selectedRange, text = '', onSuccess, type = 'html' } = props;
    const { t } = useTranslation('side')

    const onReplace = async () => {
        await replaceText(selectedRange, text, type);
        onSuccess?.();
    }
    return (
        <BaseAction icon={Replace} tip={t('replace')} onClick={onReplace} />
    )
}
