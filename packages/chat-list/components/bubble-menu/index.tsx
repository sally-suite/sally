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
  const { docType, platform } = useChatState();
  const onInsertCell = async () => {
    setWaiting(true);
    const result = removeMentions(content)
    const html = await buildHtml(result);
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
  const [copyOk, setCopyOk] = React.useState(false);
  const [copyMarkOk, setCopyMarkOk] = React.useState(false);
  const buildHtml = async (text: string) => {
    const processor = unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkRehype, {
        allowDangerousHtml: true,
      })
      .use(rehypeStringify);

    const hastNode = await processor.process(text);
    const html = hastNode.value as string;
    return html;
  }
  const handleClick = async () => {
    const result = removeMentions(content)
    const html = await buildHtml(result);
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
