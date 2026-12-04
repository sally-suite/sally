import React from 'react';

/**
 * Props passed to all code renderers
 */
export interface CodeRendererProps {
    script: string;
    language: string;
    docType: string;
    isGenerating: boolean;
    expand: boolean;
    status: string;
    // Callbacks from useChatState
    appendMsg: (msg: any) => void;
    setPreview: (preview: any) => void;
    sendMsg: (msg: any) => void;
}

/**
 * Base interface that all code renderers must implement
 */
export interface ICodeRenderer {
    /**
     * Determine if this renderer can handle the given language
     */
    canHandle(language: string): boolean;

    /**
     * Render the special content (e.g., diagram, chart, visualization)
     * Return null if no special rendering is needed
     */
    renderContent(props: CodeRendererProps): React.ReactNode | null;

    /**
     * Optional: Render custom toolbar for this renderer
     * Return null to use default toolbar
     */
    renderToolbar?(props: CodeRendererProps): React.ReactNode | null;
}

/**
 * Abstract base class for code renderers
 * Provides default implementations
 */
export abstract class BaseCodeRenderer implements ICodeRenderer {
    abstract canHandle(language: string): boolean;

    renderContent(props: CodeRendererProps): React.ReactNode | null {
        return null;
    }

    renderToolbar?(props: CodeRendererProps): React.ReactNode | null {
        return null;
    }
}
