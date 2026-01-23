import React from 'react';
import { BaseCodeRenderer, CodeRendererProps } from './base-renderer';
import { ExecutableToolbar } from '../code-toolbars';

/**
 * Renderer for executable code (JavaScript and Python)
 * Provides run and edit functionality
 */
export class ExecutableRenderer extends BaseCodeRenderer {
    canHandle(language: string): boolean {
        return language === 'javascript' || language === 'python';
    }

    renderContent(props: CodeRendererProps): React.ReactNode {
        // No special visual rendering needed
        return null;
    }

    renderToolbar(props: CodeRendererProps): React.ReactNode {
        // Return executable-specific toolbar actions
        return (
            <ExecutableToolbar
                script={props.script}
                language={props.language}
                status={props.status}
                docType={props.docType}
                compact={false}
            />
        );
    }
}
