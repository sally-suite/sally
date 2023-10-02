/* eslint-disable react/no-children-prop */
import React from "react";
import { Card, CardContent } from "@chatui/core";
import Button from "../button";
import ReactMarkdown from "react-markdown";
import indroduce from "./indroduce.md";
import { template } from "chat-list/utils";
import { getChartEngine } from "chat-list/local/local";
export interface ICardChartIntroduceProps {
  onSetChartEngine?: () => void;
}

export default React.memo(function CardSelectChartEngine(
  props: ICardChartIntroduceProps
) {
  const { onSetChartEngine } = props;

  const onOk = () => {
    onSetChartEngine?.();
  };
  const currentEngine =
    getChartEngine() === "echarts" ? "ECharts" : "Google Chart";
  return (
    <Card size="xl" className="w-card">
      <CardContent className=" flex flex-col justify-center overflow-hidden">
        <ReactMarkdown
          className={`markdown`}
          children={template(indroduce, {
            currentEngine,
          })}
        />
        <Button className="mt-2" action="change-chart-engine" onClick={onOk}>
          Change Chart Engine
        </Button>
      </CardContent>
    </Card>
  );
});
