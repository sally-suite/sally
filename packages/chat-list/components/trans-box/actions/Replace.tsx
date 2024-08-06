import React, { useRef } from 'react'
import BaseAction from './base-action';
import { Replace } from 'lucide-react';
import { copyByClipboard } from 'chat-list/utils';
import { SelectedRange } from '../plugins/types';
import { replace } from '../utils/selection';
import { useTranslation } from 'react-i18next';

interface IReplaceActionProps {
    selectedRange: SelectedRange;
    text?: string;
}


export default function ReplaceAction(props: IReplaceActionProps) {
    const { selectedRange, text = '' } = props;
    const { t } = useTranslation('side')

    const onReplace = async () => {
        await replace(selectedRange, text);
    }
    return (
        <BaseAction icon={Replace} tip={t('replace')} onClick={onReplace} />
    )
}
