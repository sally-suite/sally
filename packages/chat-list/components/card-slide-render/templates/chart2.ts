import { ChartTypes, ICellOption, ISlideItem, ITableCell, Slide, SlideElement, TextBlock, Theme } from "chat-list/types/api/slide";
import { titleFontSize, contentY } from './constants';
import { generateEChartsOption, renderEChart } from "chat-list/utils/chart";
import { hexToRgba } from "chat-list/utils";

const SLIDE_WIDTH = 13.3;
const SLIDE_HEIGHT = 7.5;
const MARGIN_X = 0.7;

export async function render(slideItem: ISlideItem, theme: Theme): Promise<Slide> {
    const elements: SlideElement[] = [];
    let yPosition = 0.5;
    const contentWidth = SLIDE_WIDTH - (MARGIN_X * 2);

    // Add title
    elements.push({
        type: 'title',
        content: slideItem.title,
        style: {
            fontSize: titleFontSize,
            color: theme.colors.title,
            fontFamily: theme.fonts.title,
            bold: true,
        },
        position: { x: MARGIN_X, y: yPosition },
        size: { width: contentWidth, height: 0.8 },
    });

    // Update yPosition for description
    yPosition = contentY;

    // Add description text if exists
    if (slideItem.text) {
        const descriptionHeight = 1.5; // Allocate fixed height for description
        elements.push({
            type: 'text',
            content: [{
                text: slideItem.text,
                type: 'paragraph',
                style: {
                    bold: false,
                    fontSize: 16,
                    spaceBefore: 6,
                    spaceAfter: 4,
                    color: theme.colors.body,
                    fontFamily: theme.fonts.body,
                    bullet: false
                }
            }],
            style: {
                fontSize: 18,
                color: theme.colors.body,
                fontFamily: theme.fonts.body,
                valign: 'top'
            },
            position: { x: MARGIN_X, y: yPosition },
            size: { width: contentWidth, height: descriptionHeight },
        });

        // Update yPosition for table
        yPosition += descriptionHeight + 0.1;
    }
    // Add table on the right if exists
    if (slideItem.data && slideItem.data.length > 0) {
        const remainingHeight = SLIDE_HEIGHT - yPosition - 0.5; // Calculate remaining space for table

        const chartType = slideItem.chartType || 'bar';
        // eslint-disable-next-line no-case-declarations
        const config = generateEChartsOption(chartType, slideItem.data, {
            title: '',
            titleColor: theme.colors.title,
            labelColor: theme.colors.body,
        });
        // eslint-disable-next-line no-case-declarations
        const chartImg = renderEChart({
            ...config,
            width: `${contentWidth * 96}px`,
            height: `${remainingHeight * 96}px`,
            backgroundColor: hexToRgba(theme.colors.highlight, 1 - 90 / 100),
        });
        elements.push({
            type: 'chart',
            chartType: slideItem.chartType || 'bar',
            chartImage: chartImg,
            data: slideItem.data,
            style: {
                fontSize: 18,
                color: theme.colors.body,
                fontFamily: theme.fonts.body,
                valign: 'top',
                rectRadius: 0.2,
                fill: {
                    color: theme.colors.highlight,
                    transparency: 90
                }
            },
            position: { x: MARGIN_X, y: yPosition },
            size: { width: contentWidth, height: remainingHeight },
        });
    }

    return {
        id: '',
        layout: 'CUSTOM',
        background: {
            color: theme.colors.background
        },
        elements: elements,
        notes: slideItem.notes
    };
}

export default {
    render,
    name: 'top desc ,bottom chart',
    image: false,
};

const buildRender = (type: string) => {
    return function render(slideItem: ISlideItem, theme: Theme): Promise<Slide> {
        const elements: SlideElement[] = [];
        let yPosition = 0.5;
        const contentWidth = SLIDE_WIDTH - (MARGIN_X * 2);

        // Add title
        elements.push({
            type: 'title',
            content: slideItem.title,
            style: {
                fontSize: titleFontSize,
                color: theme.colors.title,
                fontFamily: theme.fonts.title,
                bold: true,
            },
            position: { x: MARGIN_X, y: yPosition },
            size: { width: contentWidth, height: 0.8 },
        });

        // Update yPosition for description
        yPosition = contentY;

        // Add description text if exists
        if (slideItem.text) {
            const descriptionHeight = 1.5; // Allocate fixed height for description
            elements.push({
                type: 'text',
                content: [{
                    text: slideItem.text,
                    type: 'paragraph',
                    style: {
                        bold: false,
                        fontSize: 16,
                        spaceBefore: 6,
                        spaceAfter: 4,
                        color: theme.colors.body,
                        fontFamily: theme.fonts.body,
                        bullet: false
                    }
                }],
                style: {
                    fontSize: 18,
                    color: theme.colors.body,
                    fontFamily: theme.fonts.body,
                    valign: 'top'
                },
                position: { x: MARGIN_X, y: yPosition },
                size: { width: contentWidth, height: descriptionHeight },
            });

            // Update yPosition for table
            yPosition += descriptionHeight + 0.1;
        }
        // Add table on the right if exists
        if (slideItem.data && slideItem.data.length > 0) {
            const remainingHeight = SLIDE_HEIGHT - yPosition - 0.5; // Calculate remaining space for table

            const chartType = type || slideItem.chartType || 'bar';
            // eslint-disable-next-line no-case-declarations
            const config = generateEChartsOption(chartType, slideItem.data, {
                title: '',
                titleColor: theme.colors.title,
                labelColor: theme.colors.body,
            });
            // eslint-disable-next-line no-case-declarations
            const chartImg = renderEChart({
                ...config,
                width: `${contentWidth * 96}px`,
                height: `${remainingHeight * 96}px`,
                backgroundColor: theme.colors.highlight// hexToRgba(theme.colors.highlight, 1 - 90 / 100),
            });

            elements.push({
                type: 'chart',
                chartType: type || slideItem.chartType || 'bar',
                chartImage: chartImg,
                data: slideItem.data,
                style: {
                    fontSize: 18,
                    color: theme.colors.body,
                    fontFamily: theme.fonts.body,
                    valign: 'top',
                    fill: {
                        color: theme.colors.highlight,
                    }
                },
                position: { x: MARGIN_X, y: yPosition },
                size: { width: contentWidth, height: remainingHeight },
            });
        }

        return {
            id: '',
            layout: 'CUSTOM',
            background: {
                color: theme.colors.background
            },
            elements: elements,
            notes: slideItem.notes
        };
    }
}


export const buildChartTpls = () => {
    const tpls = [];
    for (const chartType of ChartTypes) {
        const tpl = buildRender(chartType);
        tpls.push({
            render: tpl,
            name: chartType,
            image: false,
        });
    }
    return tpls;
}