import React, { useState } from 'react';
import sheetApi from '@api/sheet';
import docApi from '@api/doc';

// import rehypeSanitize from 'rehype-sanitize'
import rehypeStringify from 'rehype-stringify';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import remarkGfm from 'remark-gfm';
import { unified } from 'unified';
import { copyByClipboard } from 'chat-list/utils';
import useChatState from 'chat-list/hook/useChatState';
import { Check, Code, Copy, FileOutput, Heading, Loader2 } from 'lucide-react';

interface IBubbleMenuProps {
  onTypeChange?: (isMark: boolean) => void;
  content: string;
  className: string;
}

export default React.memo(function index(props: IBubbleMenuProps) {
  const { content, onTypeChange, className } = props;
  const [waiting, setWaiting] = useState(false);
  const [isMark, setIsMark] = useState(false)
  const chatState = useChatState();
  const onInsertCell = async () => {
    setWaiting(true);
    if (chatState.docType === 'sheet') {
      await sheetApi.insertText(content);
    } else {
      await docApi.insertText(content);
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

    const processor = unified()
      .use(remarkParse)
      .use(remarkGfm)
      .use(remarkRehype, {
        allowDangerousHtml: true,
      })
      .use(rehypeStringify);

    const hastNode = await processor.process(content);
    const html = hastNode.value as string;
    // console.log(html)
    await copyByClipboard(content, `<div class="markdown">${html}</div>`);
    setCopyOk(true);
    setTimeout(() => {
      setCopyOk(false);
    }, 1000);
  };
  const onCopyMark = async () => {
    console.log(content)
    await copyByClipboard(content);
    setCopyMarkOk(true);
    setTimeout(() => {
      setCopyMarkOk(false);
    }, 1000);
  }
  return (
    <div
      className={`absolute flex flex-row bottom-1 right-1 ${className}`}
    >
      {/* <div> */}
      <div
        className=" flex justify-center items-center cursor-pointer w-5 h-5 ml-1 border bg-white rounded"
        title="Copy"
        onClick={handleClick}
      >
        {/* <Icon
          className={`h-full w-full cursor-pointer`}
          style={{
            margin: 0,
            padding: 0,
            fill: copyOk ? 'green' : '',
          }}
          onClick={handleClick}
          type={copyOk ? 'check' : 'copy'}
        /> */}
        {
          copyOk && <Check height={14} width={14} color={copyOk ? 'green' : ''} />
        }
        {
          !copyOk && <Copy height={14} width={14} />
        }
      </div>
      <div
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
      </div>
      <div
        className=" flex justify-center items-center w-5 h-5 ml-1 border cursor-pointer bg-white rounded"
        title="Insert to Sheet/Doc"
        onClick={onInsertCell}
      >
        {waiting && <Loader2 height={14} width={14} className='rotate' />}
        {!waiting && (
          // <Icon
          //   type="file"
          //   className="cursor-pointer"
          //   onClick={onInsertCell}
          //   style={{
          //     width: '90%',
          //     height: '90%',
          //   }}
          // />
          <FileOutput height={14} width={14} />
        )}
      </div>


      {/* </div> */}
      {/* <div
        className=" absolute top-0 right-2 cursor-pointer"
        onClick={onClickMenu}
      >
        ···
      </div> */}
      {/* {open && (
        <>
          <div
            className=" fixed top-0 right-0 left-0 bottom-0 bg-transparent z-10"
            onClick={() => setOpen(false)}
          ></div>
          <div className=" absolute flex flex-col top-4 right-2 rounded shadow bg-gray-100 border text-sm z-20">
            <div
              className=" py-1 px-2 border-b hover:bg-gray-200 cursor-pointer"
              onClick={onCopy}
            >
              Copy
            </div>
            <div
              className="py-1 px-2 hover:bg-gray-200 cursor-pointer "
              onClick={onInsertCell}
            >
              Insert
            </div>
          </div>
        </>
      )} */}
    </div>
  );
});
