import React from 'react';
import InputContext from '../input-context';
import { useSelectedImageContext } from './use-selected-image';

interface ISelectedTextProps {
    onSelect?: (text: string) => void;
}

export default function index(props: ISelectedTextProps) {
    const { onSelect } = props;
    const { pendingImage, onAddImage, onCancelPendingImage } = useSelectedImageContext({ onSelect });

    return (
        <InputContext
            pendingImage={pendingImage}
            onAddImage={onAddImage}
            onCancelPendingImage={onCancelPendingImage}
        />
    );
}
