import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader
} from "chat-list/components/ui/card";
import { Button } from "chat-list/components/ui/button";
import Markdown from 'chat-list/components/markdown';
import docApi from '@api/doc';
import { FileText, Loader2 } from 'lucide-react';
import WordStyleConfigDialog from 'chat-list/components/word-style-config';
import useLocalStore from 'chat-list/hook/useLocalStore';
import { WordStyleConfig } from 'chat-list/types/word-style';
import { WORD_STYLE_CONFIG_KEY } from 'chat-list/config/word-style';
import { markdownToWordOOXML } from 'chat-list/utils/mark-to-ooxml';
import { chatActions } from 'chat-list/store/chat-adapter';
export default React.memo(function CardInsertText(
  props: {
    text: string;
    anchor?: string;
    style?: string;
    position?: 'before' | 'after';
    replace?: boolean;
  }
) {
  const { text, anchor, style, position: insertPosition, replace } = props;
  const { t } = useTranslation(['mark', 'base']);
  const platform = chatActions.platform;
  const { value: wordStyleConfig, setValue: setWordStyleConfig } = useLocalStore<WordStyleConfig>(WORD_STYLE_CONFIG_KEY, null);
  const [inserting, setInserting] = useState(false);
  const [insertingStyled, setInsertingStyled] = useState(false);
  const [error, setError] = useState('');

  const position = replace ? 'Replace' : undefined;

  const onInsertPlain = async () => {
    try {
      setInserting(true);
      setError('');

      if (platform == 'office' || platform == 'wps') {
        if (anchor && docApi.executeCommands) {
          const result = await docApi.executeCommands([{
            action: 'insert_element',
            anchor: anchor,
            style: style || 'P',
            text: text,
            position: insertPosition || 'after',
          }]);
          if (!result.success) {
            throw new Error(result.message || 'Insert failed');
          }
          return;
        }
        await docApi.insertText(text, { type: 'text', position });
      } else if (platform == 'google') {
        const { buildHtml } = await import('chat-list/utils');
        const html = await buildHtml(text, true);
        await docApi.insertText(html, { text, type: 'html', position });
      } else {
        await docApi.insertText(text, { type: 'text', position });
      }
    } catch (e: any) {
      setError(e.message || 'Insert failed');
    } finally {
      setInserting(false);
    }
  };

  const onInsertStyled = async (config: WordStyleConfig) => {
    try {
      setInsertingStyled(true);
      setError('');
      setWordStyleConfig(config);

      if (platform == 'office' || platform == 'wps') {
        if (anchor && docApi.executeCommands) {
          // When anchor is specified, insert with style via insert_element (plain text with style)
          const result = await docApi.executeCommands([{
            action: 'insert_element',
            anchor: anchor,
            style: style || 'P',
            text: text,
            position: insertPosition || 'after',
          }]);
          if (!result.success) {
            throw new Error(result.message || 'Styled insert failed');
          }
          return;
        }
        // Without anchor, convert markdown to OOXML for rich styled content
        const ooxmls = await markdownToWordOOXML(text, config);
        for (const item of ooxmls) {
          await docApi.insertText(item.ooxml, {
            type: 'ooxml'
          });
        }
      } else {
        // For non-office platforms, fall back to plain insert with styling hints
        const { buildHtml } = await import('chat-list/utils');
        const html = await buildHtml(text, true);
        await docApi.insertText(html, { text, type: 'html', position });
      }
    } catch (e: any) {
      setError(e.message || 'Styled insert failed');
    } finally {
      setInsertingStyled(false);
    }
  };

  const isLoading = inserting || insertingStyled;

  return (
    <Card className="w-full shadow-md overflow-hidden transition-colors dark:bg-secondary dark:border-gray-700">
      {/* <CardHeader className="p-3 pb-0">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-muted-foreground dark:text-muted-foreground">
            {t('text_to_insert', 'Text to Insert')}
          </span>
        </div>
      </CardHeader> */}
      <CardContent className="p-3 max-h-[300px] overflow-y-auto">
        <Markdown docType="doc" copyContentBtn={false}>
          {text}
        </Markdown>
        {error && (
          <div className="mt-2 text-xs text-red-500 dark:text-red-400 font-medium">
            {error}
          </div>
        )}
      </CardContent>
      <CardFooter className="p-3 pt-0 flex items-center justify-end gap-2">
        <WordStyleConfigDialog
          loading={insertingStyled}
          initConfig={wordStyleConfig}
          onExport={onInsertStyled}
          disabled={isLoading}
          triggerLabel={t('layout', 'Layout')}
          triggerVariant="outline"
        />
        <Button
          size="sm"
          variant="default"
          onClick={onInsertPlain}
          disabled={isLoading}
          className="h-8 px-4 text-xs font-semibold"
        >
          {inserting
            ? <Loader2 className="animate-spin h-3 w-3 mr-1" />
            : <FileText className="h-3 w-3 mr-1" />}
          {t('base:common.insert', 'Insert')}
        </Button>
      </CardFooter>
    </Card>
  );
});