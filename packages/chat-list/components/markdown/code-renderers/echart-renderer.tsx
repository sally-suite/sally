import React from 'react';
import { BaseCodeRenderer, CodeRendererProps } from './base-renderer';
import EChartRenderer from 'chat-list/components/echart-render';
import { parseChartOption } from 'chat-list/utils/remark-echart';

/**
 * Renderer for ECharts
 */
export class EChartCodeRenderer extends BaseCodeRenderer {
    canHandle(language: string): boolean {
        const lang = language?.toLowerCase();
        return lang === 'echart' || lang === 'echarts';
    }

    renderContent(props: CodeRendererProps): React.ReactNode {
        try {
            if (!props.script) {
                return null;
            }

            const chartConfig = parseChartOption(props.script);
            console.log(chartConfig);

            return (
                <EChartRenderer
                    config={{
                        ...chartConfig,
                        title: null
                    }}
                />
            );
        } catch (error) {
            console.error('Error parsing chart config:', error);
            return null;
        }
    }
}
