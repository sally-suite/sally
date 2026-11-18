export type ImageAnnotationKind = 'point' | 'rect';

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