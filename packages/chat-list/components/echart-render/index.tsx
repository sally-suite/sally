import React, { useEffect, useRef, useState } from 'react';
import * as echarts from 'echarts';
import { themes } from "./theme";
import IconButton from 'chat-list/components/icon-button';
import useChatState from 'chat-list/hook/useChatState';
import { useTranslation } from 'react-i18next';
import { Check, Copy, FileOutput } from 'lucide-react';
import { capitalizeFirstLetter, copyByClipboard } from 'chat-list/utils';
import { renderEChart } from 'chat-list/utils/chart';
import sheetApi from '@api/sheet';
import slideApi from '@api/slide';
import docApi from '@api/doc';

const EChartRenderer = React.memo(({ config, className = '', style = {} }: { config: any; className?: string; style?: React.CSSProperties }) => {
    const chartRef = useRef(null);
    const chartInstance = useRef<echarts.ECharts>(null);
    const [currentTheme, setCurrentTheme] = useState('default');
    const { docType } = useChatState();
    const { t } = useTranslation();
    const [copyOk, setCopyOk] = React.useState(false);

    const onSelectTheme = (value: string) => {
        setCurrentTheme(value);
        const theme = themes[value];
        window.echartTheme = theme;
        chartInstance.current.clear();
        chartInstance.current.dispose();
        chartInstance.current = echarts.init(chartRef.current, theme);
        chartInstance.current.setOption(config);

    };
    const onInsertCell = async () => {
        const dataUrl = renderEChart(config, window.echartTheme);
        const width = 600;
        const height = 400;
        if (docType === 'sheet') {
            await sheetApi.insertImage(dataUrl, width, height);
        } else if (docType === 'doc') {
            await docApi.insertImage(dataUrl, width, height);
        } else if (docType === 'slide') {
            await slideApi.insertImage(dataUrl, width, height);
        }
    }
    const onCopy = async () => {
        const dataUrl = renderEChart(config, window.echartTheme);
        await copyByClipboard(``, `<img src=${dataUrl}/>`);
        setCopyOk(true);
        setTimeout(() => {
            setCopyOk(false);
        }, 1000);
    }
    useEffect(() => {
        // Initialize chart
        if (chartRef.current) {
            if (!chartInstance.current) {
                chartInstance.current = echarts.init(chartRef.current);
            }

            // Set chart options
            console.log(config)
            chartInstance.current.setOption(config);
        }

        // Handle resize
        const handleResize = () => {
            if (chartInstance.current) {
                chartInstance.current.resize();
            }
        };

        window.addEventListener('resize', handleResize);

        // Cleanup
        return () => {
            window.removeEventListener('resize', handleResize);
            if (chartInstance.current) {
                chartInstance.current.dispose();
                chartInstance.current = null;
            }
        };
    }, []);

    return (
        <div className='flex flex-col'>
            <div
                ref={chartRef}
                className={`w-full h-64 ${className}`}
                style={style}
            />
            <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-row sm:items-center sm:space-x-1 py-2">
                {Object.keys(themes).map((theme) => {
                    return (
                        <button
                            className={`px-1 py-1 sm:px-2 bg-gray-200 rounded-md text-smfont-medium ${currentTheme == theme ? " bg-gray-500 text-white" : ""
                                }`}
                            key={theme}
                            onClick={onSelectTheme.bind(null, theme)}
                        >
                            {capitalizeFirstLetter(theme)}
                        </button>
                    );
                })}
            </div>
            <div className='flex flex-row items-center my-1'>
                <IconButton
                    onClick={onCopy}
                    className=' w-auto px-1 py-3 mr-1'
                    icon={(
                        copyOk ? Check : Copy
                    )}
                >
                    {t('common.copy')}
                </IconButton>
                {
                    docType !== 'chat' && (
                        <IconButton
                            title={t('common.insert_to_doc')}
                            onClick={onInsertCell}
                            className=' w-auto mr-1 px-1 py-3 '
                            icon={FileOutput}
                        >
                            {t('common.insert')}
                        </IconButton>
                    )
                }
            </div>

        </div>

    );
});

EChartRenderer.displayName = 'EChartRenderer';

// // Example usage:
// const ExampleChart = () => {
//   const chartConfig = {
//     title: {
//       text: '示例图表'
//     },
//     tooltip: {
//       trigger: 'axis'
//     },
//     xAxis: {
//       type: 'category',
//       data: ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
//     },
//     yAxis: {
//       type: 'value'
//     },
//     series: [
//       {
//         name: '销售额',
//         type: 'line',
//         data: [150, 230, 224, 218, 135, 147, 260]
//       }
//     ]
//   };

//   return (
//     <div className="p-4 bg-white rounded-lg shadow-md">
//       <h2 className="text-lg font-semibold mb-4">ECharts 示例</h2>
//       <EChartRenderer 
//         config={chartConfig} 
//         className="border border-gray-200 rounded" 
//         style={{ height: '400px' }} 
//       />
//     </div>
//   );
// };

export default EChartRenderer;