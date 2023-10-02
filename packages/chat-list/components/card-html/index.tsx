import React, { useRef, useState } from 'react';
import { Card, CardContent, CardTitle, CardActions, Icon } from '@chatui/core';
import Button from '../button';
import html2canvas from 'html2canvas';
import sheetApi from '@api/sheet';
import { resizeImg } from 'chat-list/utils';

export interface ICardHtmlProps {
  html: string;
  width: number;
  height: number;
}

export default function CardHtml(props: ICardHtmlProps) {
  const { html, width = 600, height = 410 } = props;
  const [loading, setLoading] = useState(true);
  const frame = useRef<HTMLIFrameElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const drawImag = async () => {
    const iframe = frame.current;
    // 获取 iframe 内部的文档对象
    const iframeDocument =
      iframe.contentDocument || iframe.contentWindow.document;

    // 获取 iframe 内部的 <body> 元素
    const iframeBody = iframeDocument.body;
    const canvas = await html2canvas(iframeBody);
    const imageDataURL = canvas.toDataURL('image/png');
    // console.log(imageDataURL);
    const newData: any = await resizeImg(imageDataURL, width, height);
    img.current.src = newData;
    setLoading(false);
  };
  const onInsertToSheet = async () => {
    // // 获取 <body> 内的 HTML 内容
    // var iframeBodyHTML = iframeBody.innerHTML;
    await sheetApi.insertImage(img.current.src);
  };
  const onHtmlLoad = () => {
    setLoading(true);
    drawImag();
  };
  return (
    <Card size="xl" className="w-card">
      <CardTitle>Add Chart (Powered by GPT3.5)</CardTitle>
      <CardContent className="flex flex-col justify-center items-center overflow-hidden">
        <div
          style={{
            height: 225,
            width: 256,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: 175,
              width: 256,
            }}
            className="flex justify-center items-center"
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

          <p>Click on Ok to insert chart to current Sheet.</p>

          <iframe
            style={{
              visibility: 'hidden',
            }}
            onLoad={onHtmlLoad}
            ref={frame}
            srcDoc={html}
            frameBorder="0"
          ></iframe>
        </div>
      </CardContent>
      <CardActions>
        <Button
          action="translate-text"
          color="primary"
          onClick={onInsertToSheet}
        >
          Ok
        </Button>
      </CardActions>
    </Card>
  );
}
