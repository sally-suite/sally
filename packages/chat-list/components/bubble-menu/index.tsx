import React, { useMemo, useState } from 'react';
import sheetApi from '@api/sheet';
import docApi from '@api/doc';
import slideApi from '@api/slide';
import api from '@api/index';

import { buildHtml, copyByClipboard, removeMentions } from 'chat-list/utils';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { useActiveRunStatus } from 'chat-list/store/chat-core/run-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { Check, Code, Copy, FileOutput, Bookmark, BookmarkCheck, Download, GitFork } from 'lucide-react';
import IconButton from '../icon-button';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';
import Button from '../button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '../ui/dropdown-menu';
import { ooxmlToWordBuffer } from 'chat-list/utils/ooxml-to-word';
import { markdownToWordOOXML } from 'chat-list/utils/mark-to-ooxml';
import { getStyleConfig } from 'chat-list/config/word-style';
import { formatTokens, cacheHitPercent } from 'chat-list/utils/format';
import type { TokenUsage } from 'chat-list/types/message';

interface IBubbleMenuProps {
  element?: HTMLElement;
  content: string;
  className?: string;
  showCopy?: boolean;
  showCopyMark?: boolean;
  showInsert?: boolean;
  showBookmark?: boolean;
  showDownload?: boolean;
  /** Token usage of the agent-loop turn that produced this message. */
  usage?: TokenUsage;
  msgId?: string;
}

export default React.memo(function index(props: IBubbleMenuProps) {
  const { element, content, showCopy = true, showCopyMark = true, showBookmark = true, showInsert = true, showDownload = false, usage, msgId, className } = props;
  const [waiting, setWaiting] = useState(false);
  const docType = chatActions.docType;
  const platform = chatActions.platform;
  const chatTree = useSessionStore((s) => s.chatTree);
  const forkBranch = chatActions.forkBranch;
  const getNodeIdByMsgId = chatActions.getNodeIdByMsgId;
  const { status } = useActiveRunStatus();
  const [copyOk, setCopyOk] = React.useState(false);
  const [copyMarkOk, setCopyMarkOk] = React.useState(false);
  const [isMarked, setIsMarked] = useState(false);
  const [downloadPopoverOpen, setDownloadPopoverOpen] = useState(false);

  const { t } = useTranslation();
  const onInsertCell = async () => {
    setWaiting(true);
    const result = removeMentions(content);
    if (docType === 'sheet') {
      await sheetApi.insertText(result);
    } else if (docType === 'slide') {
      await slideApi.insertText(result, { type: 'text' });
    } else {
      if (platform == 'office' || platform == 'wps' || platform == 'only') {
        await docApi.insertText(result, {
          text: result,
          type: 'markdown',
          position: 'Replace'
        });
      } else if (platform == 'google' || platform == 'chrome') {
        const html = await buildHtml(result, true);
        await docApi.insertText(html, { type: 'html', text: result });
      } else {
        await docApi.insertText(result, {
          type: 'markdown',
        });
      }
    }
    setWaiting(false);
  };
  // const onReplace = async () => {
  //   setWaiting(true);
  //   const result = removeMentions(content)

  //   if (platform == 'office') {
  //     await docApi.insertText(result, {
  //       type: 'text',
  //       position: 'Replace'
  //     });
  //   } else if (platform == 'google' || platform == 'chrome') {
  //     const html = await buildHtml(result, true);
  //     await docApi.insertText(html, { type: 'html', text: result, position: 'Replace' });
  //   } else {
  //     await docApi.insertText(result, { type: 'text', position: 'Replace' });
  //   }

  //   setWaiting(false);
  // }
  const onAddBookmark = async () => {
    await api.addBookmark({
      type: docType,
      agent: plugin.action,
      data: content
    });
    setIsMarked(true);
  };
  // const buildHtml = async (text: string) => {
  //   const processor = unified()
  //     .use(remarkParse)
  //     .use(remarkGfm)
  //     .use(remarkMath)
  //     .use(remarkMermaid)
  //     .use(remarkRehype, {
  //       allowDangerousHtml: true,
  //     })
  //     .use(rehypeKatex)
  //     // .use(svgToImagePlugin)
  //     .use(rehypeStringify);

  //   const hastNode = await processor.process(text);
  //   const html = hastNode.value as string;
  //   return html;
  // }
  const handleClick = async () => {
    const result = removeMentions(content);
    const html = await buildHtml(result);
    // console.log(container.current);
    // if (container.current) {
    //   html = container.current.innerHTML;
    // }
    console.log(html)
    await copyByClipboard(result, html)//`<div class="markdown" style="background-color: #fff;">${html}</div>`);
    setCopyOk(true);
    setTimeout(() => {
      setCopyOk(false);
    }, 1000);
  };
  const onCopyMark = async () => {
    const result = removeMentions(content);
    await copyByClipboard(result, result);
    setCopyMarkOk(true);
    setTimeout(() => {
      setCopyMarkOk(false);
    }, 1000);
  };
  const onDownloadWord = async () => {
    const result = removeMentions(content);
    const config = getStyleConfig('none')
    console.log(config)
    const ooxmls = await markdownToWordOOXML(result, config);
    const buffer = await ooxmlToWordBuffer(ooxmls[0].ooxml) as ArrayBuffer;
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'chatgpt.docx';
    a.click();
    setDownloadPopoverOpen(false);
  }
  const onDownloadMarkdown = async () => {
    const markdown = removeMentions(content);
    const blob = new Blob([markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'chatgpt.md';
    a.click();
    setDownloadPopoverOpen(false);
  };

  const insertTitle = useMemo(() => {
    let tip = '';
    if (docType === 'doc') {
      tip = t('common.insert_to_doc');
    } else if (docType == 'sheet') {
      tip = t('common.insert_to_sheet');
    }
    return tip;
  }, []);
  const copyTitle = useMemo(() => {
    return t('common.copy');
  }, []);

  const canFork = !!msgId && !!chatTree && !!forkBranch && status === 'done';
  const onForkBranch = () => {
    if (!canFork) return;
    const nodeId = getNodeIdByMsgId?.(msgId);
    if (nodeId) {
      forkBranch(nodeId);
    }
  };

  return (
    <div
      className={cn(` flex flex-row `, className)}
    >
      {
        showCopy && (
          <IconButton
            title={copyTitle}
            onClick={handleClick}
            className='ml-0 w-auto sm:w-auto px-1 h-6'
            icon={(
              copyOk ? Check : Copy
            )}
          >
          </IconButton>
        )
      }
      {
        process.env.NODE_ENV === 'development' && (
          <IconButton
            title="Copy Markdown"
            onClick={onCopyMark}
            className='ml-1 w-auto sm:w-auto px-1 h-6'
            icon={(
              copyMarkOk ? Check : Code
            )}
          >
          </IconButton>
        )
      }
      {/* {
        showInsert && docType == 'doc' && (
          <IconButton
            title={t('common.replace')}
            onClick={onReplace}
            className='ml-1 w-auto sm:w-auto px-1 h-6'
            icon={Replace}
          >
          </IconButton>
        )
      } */}
      {
        showInsert && docType !== 'chat' && (
          <IconButton
            title={insertTitle}
            onClick={onInsertCell}
            className='ml-1 w-auto sm:w-auto px-1 h-6'
            icon={FileOutput}
          >
          </IconButton>
        )
      }
      {/* {
        showBookmark && (
          <IconButton
            title={t('common.bookmark')}
            onClick={onAddBookmark}
            className={cn('ml-1 w-auto sm:w-auto px-1 h-6', isMarked ? 'text-primary' : '')}
            variant='secondary'
            icon={isMarked ? BookmarkCheck : Bookmark}
          >
          </IconButton>
        )
      } */}
      {
        showDownload && (
          <DropdownMenu open={downloadPopoverOpen} onOpenChange={setDownloadPopoverOpen}>
            <DropdownMenuTrigger  >
              <IconButton
                title={t('common.download')}
                className='ml-1 w-auto sm:w-auto px-1 h-6'
                icon={Download}
              >
              </IconButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-40 p-2" align="start">
              <div className="flex flex-col gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onDownloadWord}
                  className="justify-start w-full md:w-full"
                >
                  Word
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onDownloadMarkdown}
                  className="justify-start w-full md:w-full"
                >
                  Markdown
                </Button>
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
        )
      }

      {
        canFork && (
          <IconButton
            title={t('common.fork_branch', '从此处分叉新对话')}
            onClick={onForkBranch}
            className='ml-1 w-auto sm:w-auto px-1 h-6'
            icon={GitFork}
          >
          </IconButton>
        )
      }

      {usage && (
        <span
          className="ml-2 text-[11px] leading-6 text-gray-400 dark:text-muted-foreground select-none whitespace-nowrap"
          title={`input ↑${usage.promptTokens} · output ↓${usage.completionTokens} · ${usage.calls} model call${usage.calls > 1 ? 's' : ''}${usage.cacheReadTokens ? ` · cache hit ${usage.cacheReadTokens}/${usage.promptTokens} tokens` : ''}`}
        >
          ↑{formatTokens(usage.promptTokens)} ↓{formatTokens(usage.completionTokens)}
          {cacheHitPercent(usage.promptTokens, usage.cacheReadTokens) !== null && (
            <span> · {t('common.cache_hit', '缓存')} {cacheHitPercent(usage.promptTokens, usage.cacheReadTokens)}%</span>
          )}
        </span>
      )}

    </div>
  );
});
