import React from "react";
import { Card, CardContent, CardTitle, RadioGroup } from "@chatui/core";
import { ChartEngine, ChartEngines, ChartNames } from "chat-list/types/chart";
import useLocalStore from "chat-list/hook/useLocalStore";
import { SHEET_CHAT_CHART_ENGINE } from "chat-list/config/chart";

export interface ICardSelectChartEngineProps {
  onChartEngineChange?: (chartEngine: ChartEngine, label: string) => void;
}

const options = ChartEngines.map((value) => {
  return {
    value,
    label: ChartNames[value],
  };
});

export default React.memo(function CardSelectChartEngine(
  props: ICardSelectChartEngineProps
) {
  const { onChartEngineChange } = props;
  const { value: chartEngine, setValue: setChartEngine } = useLocalStore(
    SHEET_CHAT_CHART_ENGINE,
    "google"
  );
  const handleModeChange = (value: ChartEngine) => {
    setChartEngine(value);
    onChartEngineChange?.(value, ChartNames[value]);
  };
  const onOk = () => {};
  return (
    <Card size="xl" className="w-card">
      <CardTitle>Chart Setting</CardTitle>
      <CardContent className="markdown flex flex-col justify-center overflow-hidden">
        <p>
          Please select the Chart Engine you want to use and click Ok. By
          default, Google Chart will be selected.
        </p>
        <label className="label">Chart Engine:</label>
        <RadioGroup
          value={chartEngine}
          options={options}
          onChange={handleModeChange}
        />
      </CardContent>
    </Card>
  );
});
