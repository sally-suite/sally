import React, { useState } from 'react';
import sheetApi from '@api/sheet';
import docApi from '@api/doc';

// import rehypeSanitize from 'rehype-sanitize'
import rehypeStringify from 'rehype-stringify';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import remarkGfm from 'remark-gfm';
import { unified } from 'unified';
import { copyByClipboard, removeMentions } from 'chat-list/utils';
import useChatState from 'chat-list/hook/useChatState';
import { Check, Code, Copy, FileOutput, Loader2 } from 'lucide-react';
import IconButton from '../icon-button';
import { cn } from 'chat-list/lib/utils'
interface IBubbleMenuProps {
  content: string;
  className?: string;
  showCopy?: boolean;
  showCopyMark?: boolean;
  showInsert?: boolean;
}

export default React.memo(function index(props: IBubbleMenuProps) {
  const { content, showCopy = true, showCopyMark = true, showInsert = true, className } = props;
  const [waiting, setWaiting] = useState(false);
  const chatState = useChatState();
  const onInsertCell = async () => {
    setWaiting(true);
    const result = removeMentions(content)
    if (chatState.docType === 'sheet') {
      await sheetApi.insertText(result);
    } else {
      await docApi.insertText(result);
    }
    setWaiting(false);
  };
  const [copyOk, setCopyOk] = React.useState(false);
  const [copyMarkOk, setCopyMarkOk] = React.useState(false);

  const handleClick = async () => {
    // navigator.clipboard.writeText(children[0].props.children[0]);
    // const file = await unified()
    //   // .use(remarkParse)
    //   // .use(remarkRehype)
    //   // .use(remarkGfm)
    //   // .use(rehypeSanitize)
    //   // .use(rehypeStringify)
    //   .process(content);
    const result = removeMentions(content)

    const processor = unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkRehype, {
        allowDangerousHtml: true,
      })
      .use(rehypeStringify);

    const hastNode = await processor.process(result);
    const html = hastNode.value as string;
    // console.log(html)
    await copyByClipboard(result, `<div class="markdown">${html}</div>`);
    setCopyOk(true);
    setTimeout(() => {
      setCopyOk(false);
    }, 1000);
  };
  const onCopyMark = async () => {
    const result = removeMentions(content)
    await copyByClipboard(result);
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
              copyOk ? <Check height={14} width={14} color={copyOk ? 'green' : ''} /> : <Copy height={14} width={14} />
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
              copyMarkOk ? <Check height={14} width={14} color={copyMarkOk ? 'green' : ''} /> : <Code height={14} width={14} />
            )}
          />
        )
      }
      {
        showInsert && (
          <IconButton
            title={`Insert to ${chatState.docType === 'sheet' ? " Sheet" : "Doc"}`}
            onClick={onInsertCell}
            className='ml-1'
            icon={<FileOutput height={14} width={14} />}
          />
        )
      }
    </div>
  );
});
