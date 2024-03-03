import React, { useRef, useState } from 'react';
import sheetApi from '@api/sheet';
import docApi from '@api/doc';

// import rehypeSanitize from 'rehype-sanitize'
import rehypeStringify from 'rehype-stringify';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import remarkMath from 'remark-math'
import rehypeMathjax from 'rehype-mathjax'

import remarkGfm from 'remark-gfm';
import { unified } from 'unified';
import { copyByClipboard, removeMentions } from 'chat-list/utils';
import useChatState from 'chat-list/hook/useChatState';
import { Check, Code, Copy, FileOutput } from 'lucide-react';
import IconButton from '../icon-button';
import { cn } from 'chat-list/lib/utils'

import Markdown from '../markdown/origin'
interface IBubbleMenuProps {
  element?: HTMLElement;
  content: string;
  className?: string;
  showCopy?: boolean;
  showCopyMark?: boolean;
  showInsert?: boolean;
}


// export async function svgToImage(svgXml: string) {
//   const rect = svgElement.getBoundingClientRect();
//   const width = rect.width * 4;
//   const height = rect.height * 4;
//   const canvas = document.createElement('canvas');
//   // canvas.style.width = `${rect.width * 4}px`;
//   // canvas.style.height = `${rect.height * 4}px`;
//   const ctx = canvas.getContext('2d')
//   // const svgXml = new XMLSerializer().serializeToString(svgElement);
//   // console.log(svgXml)
//   const v = await Canvg.from(ctx, svgXml)
//   v.resize(width, height, 'xMidYMid meet')
//   await v.render()

//   const imageDataURL = canvas.toDataURL('image/png');
//   return imageDataURL;
// }

function svgToImagePlugin() {
  return (tree, file) => {
    // 遍历文档树，找到包含 SVG 的节点
    tree.children.forEach(node => {
      console.log(node.tagName);
      if (node.tagName === 'svg') {
        debugger;
        // // 将 SVG 转为图像
        // const svgString = stringify(node);
        // sharp(Buffer.from(svgString))
        //   .toFormat('png') // 这里可以根据需要选择不同的图像格式
        //   .toFile('output.png', (err, info) => {
        //     if (err) {
        //       console.error(err);
        //     } else {
        //       console.log('Image saved:', info);
        //     }
        //   });

        // // 从文档中移除原始的 SVG 节点
        // const index = tree.children.indexOf(node);
        // tree.children.splice(index, 1);

      }
    });
  };
}


export default React.memo(function index(props: IBubbleMenuProps) {
  const { element, content, showCopy = true, showCopyMark = true, showInsert = true, className } = props;
  const [waiting, setWaiting] = useState(false);
  const { docType, platform } = useChatState();
  const [copyOk, setCopyOk] = React.useState(false);
  const [copyMarkOk, setCopyMarkOk] = React.useState(false);
  const container = useRef(null)
  const onInsertCell = async () => {
    setWaiting(true);
    const result = removeMentions(content)
    let html = await buildHtml(result);
    if (element) {
      html = element.innerHTML;
      console.log(element)
      console.log(html)
    }
    if (docType === 'sheet') {
      await sheetApi.insertText(result);
    } else {
      if (platform === 'only') {
        await docApi.insertText(html);
      } else {
        await docApi.insertText(result);
      }
    }
    setWaiting(false);
  };

  const buildHtml = async (text: string) => {
    const processor = unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkMath)
      .use(remarkRehype, {
        allowDangerousHtml: true,
      })
      .use(rehypeMathjax)
      // .use(svgToImagePlugin)
      .use(rehypeStringify);

    const hastNode = await processor.process(text);
    const html = hastNode.value as string;
    console.log(html)
    return html;
  }
  const handleClick = async () => {
    const result = removeMentions(content)
    let html = await buildHtml(result);
    console.log(container.current)
    if (container.current) {
      html = container.current.innerHTML;
    }
    await copyByClipboard(result, `<div class="markdown" style="background-color: #fff;">${html}</div>`);
    setCopyOk(true);
    setTimeout(() => {
      setCopyOk(false);
    }, 1000);
  };
  const onCopyMark = async () => {
    const result = removeMentions(content)
    await copyByClipboard(result, result);
    setCopyMarkOk(true);
    setTimeout(() => {
      setCopyMarkOk(false);
    }, 1000);
  }

  return (
    <div
      className={cn(` flex flex-row `, className)}
    >
      {
        showCopy && (
          <IconButton
            title="Copy"
            onClick={handleClick}
            className='ml-1'
            icon={(
              copyOk ? Check : Copy
            )}
          />
        )
      }
      {
        showCopyMark && (
          <IconButton
            title="Copy Markdown"
            onClick={onCopyMark}
            className='ml-1'
            icon={(
              copyMarkOk ? Check : Code
            )}
          />
        )
      }
      {
        showInsert && (
          <IconButton
            title={`Insert to ${docType === 'sheet' ? " Sheet" : "Doc"}`}
            onClick={onInsertCell}
            className='ml-1'
            icon={FileOutput}
          />
        )
      }
    </div>
  );
});
