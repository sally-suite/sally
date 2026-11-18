export interface ImageEditPreset {
    id: string;
    labelKey: string;
    defaultLabel: string;
    promptHint: string;
}

export const IMAGE_EDIT_PRESETS: ImageEditPreset[] = [
    {
        id: 'remove_background',
        labelKey: 'base:common.image_preset_remove_bg',
        defaultLabel: 'Remove background',
        promptHint: 'Remove the background and keep the main subject with a transparent or clean backdrop.',
    },
    {
        id: 'cutout',
        labelKey: 'base:common.image_preset_cutout',
        defaultLabel: 'Cut out subject',
        promptHint: 'Precisely cut out the main subject from the image (matting).',
    },
    {
        id: 'upscale',
        labelKey: 'base:common.image_preset_upscale',
        defaultLabel: 'Upscale',
        promptHint: 'Upscale and enhance detail while preserving the composition.',
    },
    {
        id: 'outpaint',
        labelKey: 'base:common.image_preset_outpaint',
        defaultLabel: 'Extend canvas',
        promptHint: 'Extend the image canvas outward naturally (outpainting).',
    },
    {
        id: 'remove_watermark',
        labelKey: 'base:common.image_preset_remove_wm',
        defaultLabel: 'Remove watermark',
        promptHint: 'Remove watermarks or logos and inpaint the area seamlessly.',
    },
    {
        id: 'restyle',
        labelKey: 'base:common.image_preset_restyle',
        defaultLabel: 'Restyle',
        promptHint: 'Restyle the image while keeping the same layout and subjects.',
    },
];