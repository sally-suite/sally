/* eslint-disable react/no-children-prop */
/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck
import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown, { uriTransformer as defaultUrlTransformer } from 'react-markdown';
import remarkGfm from 'remark-gfm';
// import remarkMath from 'remark-math';
import remarkMath2 from 'remark-math-slash';
// import rehypeKatex from 'rehype-katex'
// import rehypeMathjax from './rehype-mathjax/svg';
// import remarkMermaid from './remark-mermaidjs/browser';
import rehypeRaw from "rehype-raw";
import BubbleMenu from '../bubble-menu';
import Table from './table';
// import image from 'chat-list/utils/image';
import Image from './image';
import { NormalComponents } from 'react-markdown/lib/complex-types';
import { SpecialComponents } from 'react-markdown/lib/ast-to-react';
import Code from './code';
import { isImageLink } from 'chat-list/utils';
import CodeInline from './code-inline';
// import ErrorBoundary from 'chat-list/components/error-boundary';
// import Svg from './svg';
import rehypeKatex from 'rehype-katex';
import Katex from './katex';
// import Mathjax from './mathjax';
// import MathMark from './math';
import Link from './link';
// import remarkPlantUml from '@akebifiky/remark-simple-plantuml'
import './index.less';
// import useChatState from 'chat-list/hook/useChatState';
import { cn } from 'chat-list/lib/utils';
import FunctionCalls from './function-calls';
import Comment from './comment';
import Footnote from './footnote';
import Endnote from './endnote';
import FlowInteraction from './flow-interaction';
import { FootnoteProvider } from './footnote-context';
import FootnoteList from './footnote-list';

interface IMarkdownProps {
  docType?: string;
  supportMath?: boolean;
  copyContentBtn?: boolean;
  children: string;
  className?: string;
  components?: Partial<Omit<NormalComponents, keyof SpecialComponents> & SpecialComponents>;
  showTableMenu?: boolean;
  showBookmark?: boolean;
  showDownload?: boolean;
  mathRender?: 'katex' | 'mathjax';
  /** MarkdownFlow 交互卡片（<mdflow> 标签）提交回调：value 为选中的值，data 为完整解析结果 */
  onFlowAction?: (value: string, data: import('./flow-interaction').IFlowInteractionData) => void;
  /** 禁用 MarkdownFlow 交互卡片（如 AI 正在回复时） */
  flowDisabled?: boolean;
  /** 本条消息所属 agent-loop 轮次的 token 统计，透传给 BubbleMenu 展示 */
  usage?: import('chat-list/types/message').TokenUsage;
  /** 消息 ID，透传给 BubbleMenu 用于分叉定位 */
  msgId?: string;
}


// export function replaceImageLinks(markdownText: string,) {
//   if (!markdownText) {
//     return markdownText;
//   }
//   const regex = /(!{0,1})\[(.*?)\]\((.*?)\)/g;
//   // 使用replace方法替换匹配到的图片链接
//   const replacedText = markdownText.replace(regex, function (match, type = '', altText, imageUrl) {
//     // match是整个匹配到的字符串，altText是第一个捕获组，即alt文本，imageUrl是第二个捕获组，即图片链接部分
//     // 在这里你可以根据需要进行逻辑处理，例如替换成固定链接或者加上额外的参数
//     const newImageUrl = await image.get(imageUrl);
//     if (newImageUrl) {
//       return `![${altText}](${newImageUrl})`;
//     }
//     // 判断链接是否为图片链接，判断是base64图片，还是链接
//     if (imageUrl.match(/\.(jpg|jpeg|png|gif|bmp)$/i) || imageUrl.match(/^data:image\//i)) {
//       return `![${altText}](${imageUrl})`;
//     }
//     return `${type}[${altText}](${imageUrl})`;
//   });

//   return replacedText;
// }

// 定义一个处理函数，它会在 Markdown 渲染前预处理内容
const processMarkdown = (content) => {
  if (!content) return '';
  let processed = content;

  processed = processed// replaceImageLinks(children)
    // Complete <function_calls>...</function_calls>
    .replace(/<function_calls>\s*([\s\S]*?)\s*<\/function_calls>/g, (_, p1) => {
      return `\n\`\`\`function_calls\n${p1}\n\`\`\`\n`;
    })
    // Streaming: opening tag with no closing tag yet
    .replace(/<function_calls>\s*([\s\S]*)$/, (_, p1) => {
      return `\n\`\`\`function_calls\n${p1}\n\`\`\`\n`;
    })
    // Streaming: MarkdownFlow interaction tag without closing tag yet
    .replace(/<mdflow>\s*([\s\S]*)$/, '<mdflow>$1</mdflow>');


  // Step 2: 将 [[页面名]] 或 [[页面名|别名]] 转为 resolve 链接
  // 优先匹配带别名的 [[name|display]]，再匹配纯 [[name]]
  processed = processed.replace(
    /\[\[([^\]]+?)(?:\|([^\]]+?))?\]\]/g,
    (match, pageName, display) => {
      const text = display || pageName;
      return `[${text}](wiki/${encodeURIComponent(pageName)})`;
    }
  );
  // 流式场景：处理未闭合的 [[xxx（没有 ]]
  processed = processed.replace(
    /\[\[([^\]]*)$/gm,
    (match, content) => content ? `[${content}](wiki/${encodeURIComponent(content)})` : match
  );

  return processed;
};


export default React.memo(function Markdown(props: IMarkdownProps) {
  const {
    docType = 'doc',
    copyContentBtn = true,
    children,
    className,
    components = {},
    showTableMenu = true,
    supportMath = true,
    showBookmark = true,
    showDownload = false,
    mathRender = 'katex',
    onFlowAction,
    flowDisabled,
    usage,
    msgId,
  } = props;
  const [root, setRoot] = useState(null);
  const container = useRef();

  useEffect(() => {
    setRoot(container.current);
  }, []);

  // 放行内部约定的链接格式（单元格引用/锚点/wiki 解析链接），其余仍走默认安全转换
  const urlTransform = (uri: string) => {
    let decoded = uri || '';
    try {
      decoded = decodeURIComponent(decoded);
    } catch (e) {
      // ignore，保留原值
    }
    if (
      decoded.startsWith('!') ||
      decoded.startsWith('§') ||
      /^@[\w-]+$/.test(decoded) ||
      /^T\d+/.test(decoded) ||
      decoded.startsWith('wiki/')
    ) {
      return uri;
    }
    return defaultUrlTransformer(uri);
  };

  const content = processMarkdown(children);
  let remarkPlugins = [remarkGfm];
  let rehypePlugins = [rehypeRaw];
  if (supportMath) {
    remarkPlugins = [remarkGfm, remarkMath2];
    // rehypePlugins = mathRender == 'mathjax' ? [rehypeMathjax, rehypeRaw] : [rehypeKatex, rehypeRaw];
    rehypePlugins = [rehypeKatex, rehypeRaw]
  }
  // let comps = {}
  // if (mathRender == 'mathjax') {
  //   comps = {
  //     svg: ({ node, ...props }: any) => {
  //       // console.log(node)
  //       return <Svg {...props}></Svg>;
  //     },
  //   }
  // }

  return (
    <FootnoteProvider>
      <div className={cn(
        `relative group w-full dark:text-foreground`,
        className,
        copyContentBtn ? 'mb-6' : ''
      )}>
        <div ref={container}>
          <ReactMarkdown
            className={`markdown`}
            children={content}
            transformLinkUri={urlTransform}
            components={{
              // ...comps,
              pre: (props: any) => {
                const child = Array.isArray(props.children) ? props.children[0] : props.children;
                if (child?.props?.className === 'language-function_calls') {
                  const script = Array.isArray(child.props.children) ? child.props.children[0] : child.props.children;
                  return <FunctionCalls>{script}</FunctionCalls>;
                }
                return <Code {...props} />;
              },
              code: CodeInline,
              a: ({ node, ...props }: any) => {
                const url = props.href as string;
                if (isImageLink(url)) {
                  return <Image src={url} />;
                }
                return <Link target='_blank' {...props}></Link>;
              },
              img: ({ node, ...props }: any) => {
                // console.log(props)
                return <Image {...props}></Image>;
              },
              table: ({ node, ...props }: any) => {
                return <Table showMenu={showTableMenu} {...props}></Table>;
              },
              span: ({ node, ...props }: any) => {
                // 如果class名为katex-display，则不渲染
                if (props.className === 'katex-display') {
                  return <Katex {...props}></Katex>;
                }
                if (props.className === 'katex') {
                  return <Katex {...props}></Katex>;
                }
                return <span {...props}></span>;
              },
              // "mjx-container": ({ node, ...props }: any) => {
              //   return <Mathjax {...props}></Mathjax>;
              // },
              function_calls: FunctionCalls,
              comment: Comment,
              footnote: Footnote,
              endnote: Endnote,
              mdflow: (flowProps: any) => (
                <FlowInteraction onAction={onFlowAction} disabled={flowDisabled}>
                  {flowProps.children}
                </FlowInteraction>
              ),
              // 'function-calls': FunctionCalls,
              ...components
            }}
            remarkPlugins={remarkPlugins}
            rehypePlugins={rehypePlugins}
          />
          <FootnoteList />
        </div>
        {copyContentBtn && (
          <BubbleMenu
            className="absolute -bottom-[28px] left-1 "
            element={root}
            content={content}
            showBookmark={showBookmark}
            showDownload={showDownload}
            usage={usage}
            msgId={msgId}
          />
        )}
      </div>
    </FootnoteProvider>
  );
});
