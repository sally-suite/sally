import React, { useRef } from 'react'
import BaseAction from './base-action';
import { Replace } from 'lucide-react';
import { SelectedRange } from '../plugins/types';
import { replaceText } from 'chat-list/utils/writing';
import { useTranslation } from 'react-i18next';
import { buildHtml } from 'chat-list/utils';

interface IReplaceActionProps {
    selectedRange: SelectedRange;
    text?: string;
    type?: 'text' | 'html';
    onSuccess?: () => void;
}


export default function ReplaceAction(props: IReplaceActionProps) {
    const { selectedRange, text = '', onSuccess, type } = props;
    const { t } = useTranslation('side')

    const onReplace = async () => {
        let content = text;
        if (!type) {
            let ty: 'text' | 'html' = 'text';
            if (selectedRange instanceof Range) {
                content = await buildHtml(text, true)
                ty = 'html'
            }
            await replaceText(selectedRange, content, ty);
        } else if (type == 'html') {
            content = await buildHtml(text, true)
            await replaceText(selectedRange, content, type);
        } else {
            await replaceText(selectedRange, content, type);
        }

        onSuccess?.();
    }
    return (
        <BaseAction icon={Replace} tip={t('replace')} onClick={onReplace} />
    )
}
