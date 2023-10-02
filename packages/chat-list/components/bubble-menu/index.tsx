import React, { useState } from 'react';
import sheetApi from '@api/sheet';
import { Icon } from '@chatui/core';
// import rehypeSanitize from 'rehype-sanitize'
import rehypeStringify from 'rehype-stringify';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import remarkGfm from 'remark-gfm';
import { unified } from 'unified';

interface IBubbleMenuProps {
  content: string;
  className: string;
}

export default (function index(props: IBubbleMenuProps) {
  const { content, className } = props;
  const [waiting, setWaiting] = useState(false);

  const onInsertCell = async () => {
    setWaiting(true);
    await sheetApi.insertTextToDocOrSheet(content);
    setWaiting(false);
  };
  const [copyOk, setCopyOk] = React.useState(false);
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
    const html = hastNode.value;
    const htmlBlob = new Blob([html], {
      type: 'text/html',
    });
    const textBlob = new Blob([content], {
      type: 'text/plain',
    });
    navigator.clipboard.write([
      new ClipboardItem({
        [htmlBlob.type]: htmlBlob,
        [textBlob.type]: textBlob,
      }),
    ]);
    setCopyOk(true);
    setTimeout(() => {
      setCopyOk(false);
    }, 1000);
  };
  return (
    <div
      className={`absolute flex flex-row bottom-1 right-1 w-14 ${className}`}
    >
      {/* <div> */}
      <div
        className=" flex justify-center items-center w-5 h-5 ml-1 border bg-white rounded"
        title="Copy"
      >
        <Icon
          className={`h-full w-full cursor-pointer`}
          style={{
            margin: 0,
            padding: 0,
            fill: copyOk ? 'green' : '',
          }}
          onClick={handleClick}
          type={copyOk ? 'check' : 'copy'}
        />
      </div>
      <div
        className=" flex justify-center items-center w-5 h-5 ml-1 border bg-white rounded"
        title="Insert to Sheet or Doc"
      >
        {waiting && <Icon type="spinner" spin />}
        {!waiting && (
          <Icon
            type="file"
            className="cursor-pointer"
            onClick={onInsertCell}
            style={{
              width: '90%',
              height: '90%',
            }}
          />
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
