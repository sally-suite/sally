export interface ImageAspectRatioOption {
    id: string;
    /** Shown in UI, e.g. 16:9 */
    label: string;
    labelKey?: string;
    /** Value for create_images size when applicable */
    size?: string;
}

export const IMAGE_ASPECT_RATIO_DEFAULT_ID = 'default';

export const IMAGE_ASPECT_RATIOS: ImageAspectRatioOption[] = [
    { id: IMAGE_ASPECT_RATIO_DEFAULT_ID, label: 'Default', labelKey: 'base:common.image_ratio_default' },
    { id: '1:1', label: '1:1', size: '1024x1024' },
    { id: '16:9', label: '16:9', size: '1792x1024' },
    { id: '9:16', label: '9:16', size: '1024x1792' },
    { id: '4:3', label: '4:3', size: '1024x1024' },
    { id: '3:4', label: '3:4', size: '1024x1792' },
    { id: '3:2', label: '3:2', size: '1792x1024' },
    { id: '2:3', label: '2:3', size: '1024x1792' },
];