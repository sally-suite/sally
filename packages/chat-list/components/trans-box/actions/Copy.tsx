import React, { useRef } from 'react'
import BaseAction from './base-action';
import { Copy } from 'lucide-react';
import { copyByClipboard } from 'chat-list/utils';
import { useTranslation } from 'react-i18next';

interface IReplaceActionProps {
    text?: string;
}


export default function ReplaceAction(props: IReplaceActionProps) {
    const { text = '' } = props;
    const { t } = useTranslation('side')

    const onCopy = async () => {
        await copyByClipboard(text, text);
    }
    return (
        <BaseAction icon={Copy} tip={t("copy")} onClick={onCopy} />
    )
}
