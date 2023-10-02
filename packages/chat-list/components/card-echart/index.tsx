import React, { useEffect, useRef, useState } from 'react';
import { Card, CardContent, CardTitle, CardActions, Icon } from '@chatui/core';
import Button from '../button';
import sheetApi from '@api/sheet';
import ReactECharts, {
  EChartsInstance,
  EChartsOption,
} from 'echarts-for-react';
import { setChartEditValue } from 'chat-list/local/session';

export interface ICardEchartProps {
  code: string;
  data: string[][];
  // option: EChartsOption;
  width?: number;
  height?: number;
  onError: (error: Error) => void;
}

const CHART_HEIGHT = 400;
const CHART_WIDTH = 600;

export default function CardEchart(props: ICardEchartProps) {
  const {
    code,
    data,
    onError,
    width = CHART_WIDTH,
    height = CHART_HEIGHT,
  } = props;
  const [loading, setLoading] = useState(true);
  const [option, setOption] = useState<EChartsOption>(null);
  const echartRef = useRef(null);
  const img = useRef<HTMLImageElement>(null);
  const drawImag = async (echartInstance: any) => {
    if (!echartInstance) {
      return;
    }
    setLoading(true);
    // const echartInstance = instance.getEchartsInstance();
    // then you can use any API of echarts.
    const base64 = echartInstance.getDataURL();
    img.current.src = base64;
    await onInsertToSheet();
    setLoading(false);
  };
  const initFunc = (code: string) => {
    const fun = eval(`(function() {${code}; \n return createEchartOption;})`);
    return fun();
  };
  const excute = () => {
    setLoading(true);

    try {
      const fun = initFunc(code);
      const copy = JSON.parse(JSON.stringify(data));
      const option = fun(copy);
      setOption(option);
    } catch (err) {
      onError && onError(err);
    }
  };
  const onInsertToSheet = async () => {
    // // 获取 <body> 内的 HTML 内容
    // var iframeBodyHTML = iframeBody.innerHTML;
    await sheetApi.insertImage(img.current.src);
  };
  const onChartReadyCallback = (instance: EChartsInstance) => {
    // setLoading(false);
    setTimeout(() => {
      drawImag(instance);
    }, 1000);
  };
  const onOpenInWindow = async () => {
    setChartEditValue({ data, code });
    await sheetApi.showModalDialog('html/chart-edit', 'Edit Chart');
  };

  useEffect(() => {
    excute();
  }, []);

  return (
    <Card size="xl" className="w-card">
      <CardTitle>Add Chart (Powered by GPT3.5)</CardTitle>
      <CardContent className="markdown flex flex-col justify-center items-center overflow-hidden">
        <div
          className="flex justify-center items-center "
          style={{
            height: 172,
            width: 256,
          }}
        >
          {loading && <Icon type="spinner" spin />}
          <img
            style={{
              display: loading ? 'none' : 'block',
            }}
            ref={img}
            src=""
            alt=""
          />
        </div>
        <div className=" hidden">
          {option && (
            <ReactECharts
              ref={echartRef}
              option={{
                backgroundColor: '#FFF',
                ...option,
              }}
              notMerge={true}
              lazyUpdate={true}
              // theme={'theme_name'}
              onChartReady={onChartReadyCallback}
              // onEvents={EventsDict}
              opts={{
                devicePixelRatio: 1,
                width: width,
                height: height,
              }}
            />
          )}
        </div>
        <p>
          Click on Ok to insert chart to current Sheet or Edit it in new window.
        </p>
      </CardContent>
      <CardActions>
        <Button
          action="translate-text"
          color="primary"
          onClick={onInsertToSheet}
        >
          Ok
        </Button>
        <Button
          action="select-range"
          color="primary"
          onClick={onOpenInWindow}
          title="Click to excute"
        >
          Edit In Window
        </Button>
      </CardActions>
    </Card>
  );
}
