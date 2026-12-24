import React from 'react';
import { BaseCodeRenderer, CodeRendererProps } from './base-renderer';
import SvgRender from 'chat-list/components/svg-render';

/**
 * Renderer for SVG code blocks
 */
export class SvgCodeRenderer extends BaseCodeRenderer {
    canHandle(language: string): boolean {
        return language === 'svg';
    }

    renderContent(props: CodeRendererProps): React.ReactNode {
        try {
            if (!props.script) {
                return null;
            }

            return <SvgRender svg={props.script} />;
        } catch (error) {
            console.error('Error render svg:', error);
            return null;
        }
    }
}
