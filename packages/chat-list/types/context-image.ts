export type ImageAnnotationKind = 'point' | 'rect' | 'preset';

export interface ImageAnnotationMark {
    id: string;
    kind: ImageAnnotationKind;
    /** 0–100 relative to image width/height */
    x?: number;
    y?: number;
    x1?: number;
    y1?: number;
    x2?: number;
    y2?: number;
    comment?: string;
    presetKey?: string;
    /** Project-relative reference image paths the user attached to this mark */
    referencePaths?: string[];
}

export interface ImageAnnotationData {
    filePath: string;
    projectId?: number;
    marks: ImageAnnotationMark[];
}

export interface ImageReferenceData {
    filePath: string;
    projectId?: number;
}

export interface ImageAspectRatioData {
    filePath: string;
    projectId?: number;
    /** 'default' or ratio id such as 16:9 */
    aspectRatio: string;
    /** Optional API size hint */
    size?: string;
}