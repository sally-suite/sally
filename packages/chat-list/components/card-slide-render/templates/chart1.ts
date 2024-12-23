import { ChartTypes, ICellOption, ISlideItem, ITableCell, Slide, SlideElement, TextBlock, Theme } from "chat-list/types/api/slide";
import { titleFontSize, contentY } from './constants';
import { generateEChartsOption, renderEChart } from "chat-list/utils/chart";
import { hexToRgba } from "chat-list/utils";

const SLIDE_WIDTH = 13.3;
const SLIDE_HEIGHT = 7.5;
const MARGIN_X = 0.7;
const MARGIN_Y = 0.6; // 上下边距
const TABLE_WIDTH_RATIO = 0.7;

export async function render(slideItem: ISlideItem, theme: Theme): Promise<Slide> {
    const elements: SlideElement[] = [];

    // 计算水平区域宽度
    const contentWidth = SLIDE_WIDTH - (MARGIN_X * 3);
    const tableWidth = contentWidth * TABLE_WIDTH_RATIO;
    const textWidth = contentWidth - tableWidth;

    // 计算表格区域高度
    const tableHeight = SLIDE_HEIGHT - (MARGIN_Y * 2);

    // 计算左侧文本区域的总高度并确定起始位置
    const titleHeight = 0.8;
    const textSpacing = 0.3; // 标题和描述文本之间的间距
    let totalTextHeight = titleHeight;
    if (slideItem.text) {
        totalTextHeight += textSpacing + 2.0; // 假设描述文本高度为2.0
    }
    const textStartY = (SLIDE_HEIGHT - totalTextHeight) / 3; // 垂直居中

    // Add title (现在在左侧区域内)
    elements.push({
        type: 'title',
        content: slideItem.title,
        style: {
            fontSize: titleFontSize,
            color: theme.colors.title,
            fontFamily: theme.fonts.title,
            bold: true,
        },
        position: { x: MARGIN_X, y: textStartY },
        size: { width: textWidth, height: titleHeight },
    });

    // Add description text if exists
    if (slideItem.text) {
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
            position: { x: MARGIN_X, y: textStartY + titleHeight + textSpacing },
            size: { width: textWidth, height: 2.0 },
        });
    }

    // Add chart 
    if (slideItem.data && slideItem.data.length > 0) {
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
            width: `${tableWidth * 96}px`,
            height: `${tableHeight * 96}px`,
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
            position: { x: MARGIN_X * 2 + textWidth, y: MARGIN_Y },
            size: { width: tableWidth, height: tableHeight },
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
    name: 'left desc, right chart',
    image: false,
};

const buildRender = (type: string) => {
    return function (slideItem: ISlideItem, theme: Theme) {
        const elements: SlideElement[] = [];

        // 计算水平区域宽度
        const contentWidth = SLIDE_WIDTH - (MARGIN_X * 3);
        const tableWidth = contentWidth * TABLE_WIDTH_RATIO;
        const textWidth = contentWidth - tableWidth;

        // 计算表格区域高度
        const tableHeight = SLIDE_HEIGHT - (MARGIN_Y * 2);

        // 计算左侧文本区域的总高度并确定起始位置
        const titleHeight = 0.8;
        const textSpacing = 0.3; // 标题和描述文本之间的间距
        let totalTextHeight = titleHeight;
        if (slideItem.text) {
            totalTextHeight += textSpacing + 2.0; // 假设描述文本高度为2.0
        }
        const textStartY = (SLIDE_HEIGHT - totalTextHeight) / 2; // 垂直居中

        // Add title (现在在左侧区域内)
        elements.push({
            type: 'title',
            content: slideItem.title,
            style: {
                fontSize: titleFontSize,
                color: theme.colors.title,
                fontFamily: theme.fonts.title,
                bold: true,
                align: 'center'
            },
            position: { x: MARGIN_X, y: textStartY },
            size: { width: textWidth, height: titleHeight },
        });

        // Add description text if exists
        if (slideItem.text) {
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
                        bullet: false,
                        align: 'center'
                    }
                }],
                style: {
                    fontSize: 18,
                    color: theme.colors.body,
                    fontFamily: theme.fonts.body,
                    valign: 'middle',
                    align: 'center'
                },
                position: { x: MARGIN_X, y: textStartY + titleHeight + textSpacing },
                size: { width: textWidth, height: 2.0 },
            });
        }

        // Add chart 
        if (slideItem.data && slideItem.data.length > 0) {
            const chartType = type || slideItem.chartType || 'bar'
            // eslint-disable-next-line no-case-declarations
            const config = generateEChartsOption(chartType, slideItem.data, {
                title: '',
                titleColor: theme.colors.title,
                labelColor: theme.colors.body,
            });
            // eslint-disable-next-line no-case-declarations
            const chartImg = renderEChart({
                ...config,
                width: `${tableWidth * 96}px`,
                height: `${tableHeight * 96}px`,
                backgroundColor: theme.colors.highlight,// hexToRgba(theme.colors.highlight, 1 - 90 / 100),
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
                position: { x: MARGIN_X * 2 + textWidth, y: MARGIN_Y },
                size: { width: tableWidth, height: tableHeight },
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