
import React, { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath2 from 'remark-math-slash';
import rehypeMathjax from './rehype-mathjax/svg'

import BubbleMenu from '../bubble-menu';
import Table from './table';
import image from 'chat-list/utils/image';
import { NormalComponents } from 'react-markdown/lib/complex-types';
import { SpecialComponents } from 'react-markdown/lib/ast-to-react';
import ErrorBoundary from 'chat-list/components/error-boundary'
import styles from './index.module.css';
import cn from 'classnames';
import Image from './image';
import Code from './code';
import remarkMath from 'remark-math'
import rehypeRaw from "rehype-raw";
import Svg from './svg';
interface IMarkdownProps {
  copyContentBtn?: boolean;
  children: string;
  className?: string;
  components?: Partial<Omit<NormalComponents, keyof SpecialComponents> & SpecialComponents>;
  showTableMenu?: boolean;
  onInsertImage?: (img: HTMLImageElement, base64?: string) => void;
  selectedRange?: any;
}


export default React.memo(function Markdown(props: IMarkdownProps) {
  const {
    copyContentBtn = true,
    children,
    className,
    components = {},
    showTableMenu = true,
    onInsertImage,
  } = props;
  const [root, setRoot] = useState(null)

  const container = useRef();
  useEffect(() => {
    setRoot(container.current)
  }, []);

  const content = children;

  return (
    <div className={cn(styles.container, className)}>
      <div ref={container}>
        <ErrorBoundary fallback={content}>
          <ReactMarkdown
            className="markdown"
            children={content}
            components={{
              pre: ({ ...props }: any) => {
                return <Code {...props} onInsert={onInsertImage}></Code>;
              },
              svg: ({ node, ...props }: any) => {
                // console.log(node)
                return <Svg {...props} onInsert={onInsertImage}></Svg>;
              },
              a: ({ ...props }: any) => {
                return <a target='_blank' {...props}></a>;
              },
              img: ({ node, ...props }: any) => {
                // console.log(props)
                return <Image {...props} onInsert={onInsertImage}></Image>;
              },
              table: ({ node, ...props }: any) => {
                return <Table showMenu={showTableMenu} {...props}></Table>;
              },
              ...components
            }}
            remarkPlugins={[remarkGfm, remarkMath, remarkMath2]}
            rehypePlugins={[rehypeMathjax, rehypeRaw]}
          />
        </ErrorBoundary>
      </div>
      {copyContentBtn && (
        <BubbleMenu
          element={root}
          content={content}
        />
      )}
    </div>
  );
});
