import React from 'react';
import InputContext from '../../input-context';
import { useSelectedImageContext } from 'chat-list/hook/use-selected-image';

interface ISelectedTextProps {
    onSelect?: (text: string) => void;
}

export default function index(props: ISelectedTextProps) {
    const { onSelect } = props;
    const { pendingImage, onAddImage, onCancelPendingImage } = useSelectedImageContext({ onSelect });
    console.log('pendingImage', pendingImage);
    return (
        <InputContext
            pendingImage={pendingImage}
            onAddImage={onAddImage}
            onCancelPendingImage={onCancelPendingImage}
        />
    );
}
