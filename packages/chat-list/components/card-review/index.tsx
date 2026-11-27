/* eslint-disable react/no-children-prop */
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
import { Loader2, CheckCircle2, XCircle, Check, ArrowUpRight } from 'lucide-react';
import { sanitizeText } from 'chat-list/utils';
import useChatState from 'chat-list/hook/useChatState';

interface Operation {
  anchor: string;
  new_text: string;
}

export default React.memo(function CardReview(
  props: {
    operations: Operation[];
  }
) {
  const { platform } = useChatState();
  const { t } = useTranslation();
  const { operations } = props;
  const [loading, setLoading] = useState<boolean[]>(new Array(operations.length).fill(false));
  const [loadingTrack, setLoadingTrack] = useState<boolean[]>(new Array(operations.length).fill(false));
  const [loadingAll, setLoadingAll] = useState(false);
  const [loadingAllTrack, setLoadingAllTrack] = useState(false);
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [globalStatus, setGlobalStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [globalMessage, setGlobalMessage] = useState('');

  const stripTags = (text: string) => {
    if (!text) return '';
    return text
      .replace(/<del[^>]*>[\s\S]*?<\/del>/g, '')
      .replace(/<ins[^>]*>([\s\S]*?)<\/ins>/g, '$1');
  };

  const onReplaceOne = async (index: number) => {
    const newLoading = [...loading];
    newLoading[index] = true;
    setLoading(newLoading);
    setErrors(prev => ({ ...prev, [index]: '' }));
    try {
      const op = operations[index];
      const result = await docApi.executeCommands([{
        action: 'replace_text' as const,
        anchor: op.anchor,
        new_text: sanitizeText(stripTags(op.new_text))
      }]);
      if (!result.success) {
        setErrors(prev => ({ ...prev, [index]: result.message || t('common.failed') }));
      }
    } catch (err: any) {
      setErrors(prev => ({ ...prev, [index]: err.message || t('common.error') }));
    } finally {
      setLoading(prev => { const next = [...prev]; next[index] = false; return next; });
    }
  };

  const onReplaceOneTrack = async (index: number) => {
    const newLoading = [...loadingTrack];
    newLoading[index] = true;
    setLoadingTrack(newLoading);
    setErrors(prev => ({ ...prev, [index]: '' }));
    try {
      const op = operations[index];
      const result = await docApi.executeCommands([{
        action: 'replace_text' as const,
        anchor: op.anchor,
        new_text: sanitizeText(op.new_text)
      }]);
      if (!result.success) {
        setErrors(prev => ({ ...prev, [index]: result.message || t('common.failed') }));
      }
    } catch (err: any) {
      setErrors(prev => ({ ...prev, [index]: err.message || t('common.error') }));
    } finally {
      setLoadingTrack(prev => { const next = [...prev]; next[index] = false; return next; });
    }
  };

  const onReplaceAll = async () => {
    setLoadingAll(true);
    setGlobalStatus('idle');
    try {
      const commands = operations.map((op) => ({
        action: 'replace_text' as const,
        anchor: op.anchor,
        new_text: sanitizeText(stripTags(op.new_text))
      }));
      const result = await docApi.executeCommands(commands);
      if (result.success) {
        setGlobalStatus('success');
        setGlobalMessage(result.message || t('review.replace_all_success'));
      } else {
        setGlobalStatus('error');
        setGlobalMessage(result.message || t('review.replace_all_failed'));
      }
    } catch (err: any) {
      setGlobalStatus('error');
      setGlobalMessage(err.message || t('common.error_occurred'));
    } finally {
      setLoadingAll(false);
    }
  };

  const onReplaceAllTrack = async () => {
    setLoadingAllTrack(true);
    setGlobalStatus('idle');
    try {
      const commands = operations.map((op) => ({
        action: 'replace_text' as const,
        anchor: op.anchor,
        new_text: sanitizeText(op.new_text)
      }));
      const result = await docApi.executeCommands(commands);
      if (result.success) {
        setGlobalStatus('success');
        setGlobalMessage(result.message || t('review.replace_all_track_success'));
      } else {
        setGlobalStatus('error');
        setGlobalMessage(result.message || t('review.replace_all_track_failed'));
      }
    } catch (err: any) {
      setGlobalStatus('error');
      setGlobalMessage(err.message || t('common.error_occurred'));
    } finally {
      setLoadingAllTrack(false);
    }
  };

  const onFocus = async (anchor: string) => {
    try {
      await docApi.executeCommands([{ action: 'focus', anchor }]);
    } catch (err) {
      console.error('Failed to focus:', err);
    }
  };

  const isAnyLoading = loadingAll || loadingAllTrack || loading.some(Boolean) || loadingTrack.some(Boolean);

  return (
    <div className="flex flex-col gap-3">
      {/* 顶部栏：建议数 + 批量操作按钮 */}
      {operations.length > 1 && (
        <div className="flex items-center justify-between px-3 py-2 bg-background dark:bg-secondary rounded-lg dark:border dark:border-gray-700">
          <span className="text-xs text-muted-foreground">
            {/* <span className="font-medium text-foreground">{operations.length}</span> */}
          </span>
          <div className="flex gap-2">
            {
              (platform == 'office' || platform == 'wps') && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={onReplaceAllTrack}
                  disabled={isAnyLoading}
                  className="h-7 px-3 text-[10px] font-semibold"
                >
                  {loadingAllTrack
                    ? <Loader2 className="animate-spin h-3 w-3 mr-1" />
                    : <Check className="h-3 w-3 mr-1" />}
                  {t('review.replace_all_track')}
                </Button>
              )
            }

            <Button
              size="sm"
              variant="default"
              onClick={onReplaceAll}
              disabled={isAnyLoading}
              className="h-7 px-3 text-[10px] font-semibold"
            >
              {loadingAll
                ? <Loader2 className="animate-spin h-3 w-3 mr-1" />
                : <Check className="h-3 w-3 mr-1" />}
              {t('review.replace_all')}
            </Button>
          </div>
        </div>
      )}

      {/* 全局状态反馈 */}
      {globalStatus !== 'idle' && (
        <div className={`p-3 rounded-md text-xs flex items-center gap-2 shadow-sm border ${globalStatus === 'success'
          ? 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800 text-green-700 dark:text-green-400'
          : 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800 text-red-700 dark:text-red-400'
          }`}>
          {globalStatus === 'success'
            ? <CheckCircle2 size={16} className="text-green-500" />
            : <XCircle size={16} className="text-red-500" />}
          <span className="font-medium">{globalMessage}</span>
        </div>
      )}

      {/* 卡片列表 */}
      {operations.map((op, index) => {
        const isItemLoading = loading[index];
        const isItemTrackLoading = loadingTrack[index];
        const itemError = errors[index];

        return (
          <Card key={index} className="w-card shadow-md text-slate-900 dark:text-gray-100 overflow-hidden transition-colors relative dark:bg-secondary dark:border-gray-700">
            {/* 锚点：右上角绝对定位 */}
            <Button
              variant="ghost"
              size="sm"
              className="absolute top-2 right-2 h-6 px-2 text-[10px] font-mono text-slate-400 dark:text-muted-foreground hover:text-primary dark:hover:text-primary hover:bg-primary/5 dark:hover:bg-primary/10 transition-colors z-10"
              onClick={() => onFocus(op.anchor)}
              title={t('review.focus_tip')}
            >
              {op.anchor}
              <ArrowUpRight size={12} className="opacity-70 ml-0.5" />
            </Button>

            {/* 内容区：pt-8 给锚点留出距离 */}
            <CardContent className="p-3 pt-8 pb-2">
              <Markdown docType="doc" copyContentBtn={false}>
                {op.new_text}
              </Markdown>
              {itemError && (
                <div className="text-[10px] text-red-500 dark:text-red-400 mt-1 font-medium">{itemError}</div>
              )}
            </CardContent>

            <CardFooter className="p-3 pt-0 flex justify-end items-center gap-2">
              {
                (platform == 'office' || platform == 'wps'|| platform == 'only') && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 px-3 text-[10px] font-semibold"
                    onClick={() => onReplaceOneTrack(index)}
                    disabled={isItemLoading || isItemTrackLoading || loadingAll || loadingAllTrack}
                    title={t('review.replace_track_tip')}
                  >
                    {isItemTrackLoading
                      ? <Loader2 className="animate-spin h-3 w-3 mr-1" />
                      : <Check className="h-3 w-3 mr-1" />}
                    {t('review.replace_track')}
                  </Button>
                )
              }
              <Button
                variant="default"
                size="sm"
                className="h-7 px-3 text-[10px] font-semibold"
                onClick={() => onReplaceOne(index)}
                disabled={isItemLoading || isItemTrackLoading || loadingAll || loadingAllTrack}
                title={t('review.replace_clean_tip')}
              >
                {isItemLoading
                  ? <Loader2 className="animate-spin h-3 w-3 mr-1" />
                  : <Check className="h-3 w-3 mr-1" />}
                {t('common.replace')}
              </Button>
            </CardFooter>
          </Card>
        );
      })}


    </div>
  );
});