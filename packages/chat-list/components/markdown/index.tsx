// @ts-nocheck
import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import rehypeMathjax from 'rehype-mathjax'
import CodeCopyBtn from '../copy-button';
import BubbleMenu from '../bubble-menu';
import Table from './table';
import image from 'chat-list/service/image';
import Image from './image'
import { NormalComponents } from 'react-markdown/lib/complex-types';
import { SpecialComponents } from 'react-markdown/lib/ast-to-react';
import Code from './code'
import MathMark from './math'
import { isImageLink } from 'chat-list/utils';
interface IMarkdownProps {
  copyCodeBtn?: boolean;
  copyContentBtn?: boolean;
  children: string;
  className?: string;
  components?: Partial<Omit<NormalComponents, keyof SpecialComponents> & SpecialComponents>;
  showTableMenu?: boolean;
}


function replaceImageLinks(markdownText: string,) {
  const regex = /!{0,1}\[(.*?)\]\((.*?)\)/g;

  // 使用replace方法替换匹配到的图片链接
  const replacedText = markdownText.replace(regex, function (match, altText, imageUrl) {
    // match是整个匹配到的字符串，altText是第一个捕获组，即alt文本，imageUrl是第二个捕获组，即图片链接部分
    // 在这里你可以根据需要进行逻辑处理，例如替换成固定链接或者加上额外的参数
    const newImageUrl = image.get(imageUrl);
    if (newImageUrl) {
      return `![${altText}](${newImageUrl})`;
    }
    return `![${altText}](${imageUrl})`;
  });

  return replacedText;
}
export default React.memo(function Markdown(props: IMarkdownProps) {
  const {
    copyCodeBtn = true,
    copyContentBtn = true,
    children,
    className,
    components = {},
    showTableMenu = true
  } = props;
  // const Pre = ({ children }: any) => {
  //   if (!copyCodeBtn) {
  //     return <pre className='bg-slate-700 p-1'>{children}</pre>;
  //   }
  //   const content = children[0].props.children[0];
  //   return (
  //     <div
  //       className="relative py-2 rounded"
  //       style={{
  //         width: 'auto',
  //         backgroundColor: '#ededed',
  //       }}
  //     >
  //       <div className="flex justify-center items-center  h-5 absolute right-1 top-3 cursor-pointer z-10">
  //         {/* <CodeCopyBtn content={content}></CodeCopyBtn> */}
  //         <BubbleMenu content={content} showCopyMark={false} />
  //       </div>
  //       <pre className='bg-slate-700 p-1 rounded'>
  //         {children}
  //       </pre>

  //     </div>
  //   );
  // };
  const content = replaceImageLinks(children)
  return (
    <div className={`relative group w-full ${className}`}>

      <ReactMarkdown
        className={`markdown`}
        children={content}
        components={{
          pre: Code,
          // code({ node, inline, className, children, ...props }) {
          //   if (Array.isArray(children) && typeof children[0] == 'string' && (children[0] as string).startsWith('=')) {
          //     return (
          //       <code {...props} className=' inline-flex flex-row items-start relative'>
          //         <span>
          //           {children}
          //         </span>
          //         <BubbleMenu className=' text-gray-500 ml-1' content={children[0]} showCopy={false} showCopyMark={false} />
          //       </code>
          //     );
          //   }
          //   return (
          //     <code {...props} className={`${className}`}>{children}</code>
          //   )
          // },
          "mjx-container": ({ node, ...props }: any) => {
            // console.log(node)
            return <MathMark {...props} />
          },
          svg: ({ node, ...props }: any) => {
            // console.log(node)
            return <svg {...props}></svg>;
          },
          a: ({ node, ...props }: any) => {
            const url = props.href;
            if (isImageLink(url)) {
              return <Image src={url} />;
            }
            return <a {...props}></a>;
          },
          img: ({ node, ...props }: any) => {
            console.log(props)
            return <Image {...props}></Image>;
          },
          table: ({ node, ...props }: any) => {
            // console.log(node);
            // console.log(node.position.start.offset, node.position.end.offset);
            // const str = children as string;
            // const t = str.substring(
            //   node.position.start.offset,
            //   node.position.end.offset
            // );
            // console.log(t);
            return <Table showMenu={showTableMenu} {...props}></Table>;
          },
          ...components
        }}
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeMathjax]}
      />
      {copyContentBtn && (
        <BubbleMenu className="absolute bottom-1 right-1 hidden group-hover:flex" content={content} />
      )}
    </div >
  );
})
