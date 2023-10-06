import React, { useEffect, useState } from 'react';
import {
  Card,
  CardContent,
  CardTitle,
  CardActions,
  CheckboxGroup,
  Input,
  Icon,
} from '@chatui/core';
import Button from '../button';
import sheetService from '@api/sheet';
import { getHeaderList } from 'chat-list/service/sheet';
import SelectList from '../select-list';
import { RadioGroup } from '@chatui/core';
import { ChartTypes } from 'chat-list/types/chart';
interface ICardFormatProps {
  autoAdd?: boolean;
  options: {
    type: string;
    title?: string;
    xAxisTitle?: string;
    yAxisTitle?: string;
    yAxisTitles?: string[];
  };
}

const chartOptions = ChartTypes.map((name) => {
  return {
    value: name,
    label: `${name} Chart`,
  };
});

function CardChart(props: ICardFormatProps) {
  const { options, autoAdd = false } = props;
  const { type = 'Line' } = options;
  const [chartType, setChartType] = useState(type);
  const [titles, setTitles] = useState([]);
  const [xValue, setXValue] = useState(options.xAxisTitle || '');
  const [yValues, setYValues] = useState(options.yAxisTitles || []);
  const [title, setTitle] = useState(options.title || '');
  const [isStacked, setIsStacked] = useState<'false' | 'true'>('false');
  const [loading, setLoading] = useState(true);
  const onAddChart = async () => {
    await sheetService.AddChart(
      chartType,
      title,
      xValue,
      '',
      yValues,
      isStacked
    );
  };
  const onSelectChart = (value: string) => {
    setChartType(value);
  };
  const initHeaders = async () => {
    setLoading(true);
    const list = await getHeaderList();
    setTitles(
      list.map((name) => {
        return {
          label: name,
          value: name,
        };
      })
    );
    setLoading(false);
  };
  const onSelectX = (val: string) => {
    setXValue(val);
  };
  const onSelectY = (vals: string[]) => {
    setYValues(vals);
  };
  const onTitleChange = (val: string) => {
    setTitle(val);
  };
  const onStackedChange = (val: 'true' | 'false') => {
    setIsStacked(val);
  };
  useEffect(() => {
    initHeaders();
  }, []);
  useEffect(() => {
    if (autoAdd) {
      sheetService.AddChart(chartType, title, xValue, '', yValues, isStacked);
    }
  }, []);
  return (
    <Card size="xl" className=" w-card">
      <CardTitle>Add Chart (Powered by Google)</CardTitle>
      <CardContent className=" flex flex-col  justify-center">
        <h3 className="label">Chart Type:</h3>
        <SelectList
          placeholder="Select Chart"
          options={chartOptions}
          value={chartType}
          onChange={onSelectChart}
        />
        <h3 className="label">X-axis:</h3>
        <div>
          {loading && <Icon type="spinner" spin />}
          {!loading && (
            <RadioGroup value={xValue} options={titles} onChange={onSelectX} />
          )}
        </div>
        <h3 className="label">Y-axis:</h3>
        <div>
          {loading && <Icon type="spinner" spin />}
          {!loading && (
            <CheckboxGroup
              value={yValues}
              options={titles}
              onChange={onSelectY}
            />
          )}
        </div>
        <h3 className="label">Stacked:</h3>
        <div>
          <RadioGroup
            value={isStacked}
            options={[
              { label: 'Yes', value: 'true' },
              { label: 'No', value: 'false' },
            ]}
            onChange={onStackedChange}
          />
        </div>
        <h3 className="label">Title:</h3>
        <div>
          <Input
            value={title}
            onChange={onTitleChange}
            placeholder="Please input chart title"
          />
        </div>
      </CardContent>
      <CardActions>
        <Button action="create" color="primary" onClick={onAddChart}>
          Ok
        </Button>
      </CardActions>
    </Card>
  );
}

export default React.memo(CardChart);
