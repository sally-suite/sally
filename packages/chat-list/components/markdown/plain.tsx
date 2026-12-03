/* eslint-disable react/no-children-prop */

import React, { } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
// import rehypeKatex from 'rehype-katex'
import Table from './table';
import image from 'chat-list/utils/image';
import Image from './image';
import { NormalComponents } from 'react-markdown/lib/complex-types';
import { SpecialComponents } from 'react-markdown/lib/ast-to-react';
import { isImageLink } from 'chat-list/utils';
import ErrorBoundary from 'chat-list/components/error-boundary';
// import Svg from './svg';
// import remarkPlantUml from '@akebifiky/remark-simple-plantuml'
import './index.less';

interface IMarkdownProps {
  children: string;
  className?: string;
  components?: Partial<Omit<NormalComponents, keyof SpecialComponents> & SpecialComponents>;
  showTableMenu?: boolean;
}


// export function replaceImageLinks(markdownText: string,) {
//   if (!markdownText) {
//     return markdownText;
//   }
//   const regex = /(!{0,1})\[(.*?)\]\((.*?)\)/g;
//   const replacedText = markdownText.replace(regex, function (match, type = '', altText, imageUrl) {
//     const newImageUrl = image.get(imageUrl);
//     if (newImageUrl) {
//       return `![${altText}](${newImageUrl})`;
//     }
//     if (imageUrl.match(/\.(jpg|jpeg|png|gif|bmp)$/i) || imageUrl.match(/^data:image\//i)) {
//       return `![${altText}](${imageUrl})`;
//     }
//     return `${type}[${altText}](${imageUrl})`;
//   });

//   return replacedText;
// }
export default React.memo(function Markdown(props: IMarkdownProps) {
  const {
    children,
    className,
    components = {},
    showTableMenu = true,
  } = props;

  const content = children;
  const remarkPlugins = [remarkGfm];
  const rehypePlugins: any[] = [];

  return (
    <div className={`relative group w-full ${className}`}>
      <ErrorBoundary fallback={content}>
        <ReactMarkdown
          className={`markdown`}
          children={content}
          components={{
            // svg: ({ node, ...props }: any) => {
            //   // console.log(node)
            //   return <Svg {...props}></Svg>;
            // },
            a: ({ node, ...props }: any) => {
              const url = props.href;
              if (isImageLink(url)) {
                return <Image src={url} />;
              }
              return <a target='_blank' {...props}></a>;
            },
            img: ({ node, ...props }: any) => {
              // console.log(props)
              return <Image {...props}></Image>;
            },
            table: ({ node, ...props }: any) => {
              return <Table showMenu={showTableMenu} {...props} showScroll={false}></Table>;
            },
            ...components
          }}
          remarkPlugins={remarkPlugins}
          rehypePlugins={rehypePlugins}
        />
      </ErrorBoundary>
    </div>
  );
});
