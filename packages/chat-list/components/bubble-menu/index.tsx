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
interface IBubbleMenuProps {
  content: string;
  className: string;
}

export default React.memo(function index(props: IBubbleMenuProps) {
  const { content, className } = props;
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
      className={`absolute flex flex-row bottom-1 right-1 ${className}`}
    >
      {/* <div
        className=" flex justify-center items-center cursor-pointer w-5 h-5 ml-1 border bg-white rounded"
        title="Copy"
        onClick={handleClick}
      >
        {
          copyOk && <Check height={14} width={14} color={copyOk ? 'green' : ''} />
        }
        {
          !copyOk && <Copy height={14} width={14} />
        }
      </div> */}
      <IconButton
        title="Copy"
        onClick={handleClick}
        icon={(
          copyOk ? <Check height={14} width={14} color={copyOk ? 'green' : ''} /> : <Copy height={14} width={14} />
        )}
      />
      {/* <div
        className=" flex justify-center items-center w-5 h-5 ml-1 border cursor-pointer bg-white rounded"
        title="Copy Markdown"
        onClick={onCopyMark}
      >
        {
          copyMarkOk && <Check height={14} width={14} color={copyOk ? 'green' : ''} />
        }
        {!copyMarkOk && (
          <Code height={14} width={14} />
        )}
      </div> */}
      <IconButton
        title="Copy Markdown"
        onClick={onCopyMark}
        icon={(
          copyMarkOk ? <Check height={14} width={14} color={copyMarkOk ? 'green' : ''} /> : <Code height={14} width={14} />
        )}
      />
      {/* <div
        className=" flex justify-center items-center w-5 h-5 ml-1 border cursor-pointer bg-white rounded"
        title="Insert to Sheet/Doc"
        onClick={onInsertCell}
      >
        {waiting && <Loader2 height={14} width={14} className='rotate' />}
        {!waiting && (
          <FileOutput height={14} width={14} />
        )}
      </div> */}
      <IconButton
        title="Insert to Sheet/Doc"
        onClick={onInsertCell}
        icon={<FileOutput height={14} width={14} />}
      />
    </div>
  );
});
