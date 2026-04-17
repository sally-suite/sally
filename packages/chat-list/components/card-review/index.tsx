/* eslint-disable react/no-children-prop */
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Card,
  CardContent,
  CardTitle,
  CardFooter
} from "chat-list/components/ui/card";
import { Button } from "chat-list/components/ui/button";
import Markdown from 'chat-list/components/markdown';
import docApi from '@api/doc';
import { Loader2, CheckCircle2, XCircle, Check, Link2 } from 'lucide-react';
import { sanitizeText } from 'chat-list/utils';

interface Operation {
  anchor: string;
  new_text: string;
}

export default React.memo(function CardReview(
  props: {
    operations: Operation[];
  }
) {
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
      .replace(/<del[^>]*>[\s\S]*?<\/del>/g, '')  // 匹配 <del ...>...</del>
      .replace(/<ins[^>]*>([\s\S]*?)<\/ins>/g, '$1');  // 匹配 <ins ...>...</ins>
  };

  const onReplaceOne = async (index: number) => {
    const newLoading = [...loading];
    newLoading[index] = true;
    setLoading(newLoading);
    setErrors(prev => ({ ...prev, [index]: '' }));

    try {
      const op = operations[index];
      const command = {
        action: 'replace_text' as const,
        anchor: op.anchor,
        new_text: sanitizeText(stripTags(op.new_text))
      };
      const result = await docApi.executeCommands([command]);
      if (result.success) {
        // Success feedback handled by button remaining active or global message
      } else {
        setErrors(prev => ({ ...prev, [index]: result.message || t('common.failed') }));
      }
    } catch (err: any) {
      setErrors(prev => ({ ...prev, [index]: err.message || t('common.error') }));
    } finally {
      setLoading(prev => {
        const next = [...prev];
        next[index] = false;
        return next;
      });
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

  const onReplaceOneTrack = async (index: number) => {
    const newLoading = [...loadingTrack];
    newLoading[index] = true;
    setLoadingTrack(newLoading);
    setErrors(prev => ({ ...prev, [index]: '' }));

    try {
      const op = operations[index];
      const command = {
        action: 'replace_text' as const,
        anchor: op.anchor,
        new_text: sanitizeText(op.new_text)
      };
      const result = await docApi.executeCommands([command]);
      if (result.success) {
        // Success feedback
      } else {
        setErrors(prev => ({ ...prev, [index]: result.message || t('common.failed') }));
      }
    } catch (err: any) {
      setErrors(prev => ({ ...prev, [index]: err.message || t('common.error') }));
    } finally {
      setLoadingTrack(prev => {
        const next = [...prev];
        next[index] = false;
        return next;
      });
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

  return (
    <div className="flex flex-col gap-3">
      {operations.map((op, index) => {
        const isItemLoading = loading[index];
        const isItemTrackLoading = loadingTrack[index];
        const itemError = errors[index];

        return (
          <Card key={index} className="w-card shadow-md text-slate-900 overflow-hidden transition-colors">
            <CardContent className="p-3 pb-2">
              <Markdown docType="doc" copyContentBtn={false}>
                {op.new_text}
              </Markdown>
              {itemError && <div className="text-[10px] text-red-500 mt-1 font-medium">{itemError}</div>}
            </CardContent>
            <CardFooter className="p-3 pt-0 flex justify-end items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-[10px] font-mono text-slate-400 hover:text-primary hover:bg-primary/5 transition-colors"
                onClick={() => onFocus(op.anchor)}
                title={t('review.focus_tip')}
              >
                {op.anchor}
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 px-3 text-[10px] font-semibold"
                  onClick={() => onReplaceOneTrack(index)}
                  disabled={isItemLoading || isItemTrackLoading || loadingAll || loadingAllTrack}
                  title={t('review.replace_track_tip')}
                >
                  {isItemTrackLoading ? (
                    <Loader2 className="animate-spin h-3 w-3 mr-1" />
                  ) : (
                    <Check className="h-3 w-3 mr-1" />
                  )}
                  {t('review.replace_track')}
                </Button>
                <Button
                  variant="default"
                  size="sm"
                  className="h-7 px-3 text-[10px] font-semibold"
                  onClick={() => onReplaceOne(index)}
                  disabled={isItemLoading || isItemTrackLoading || loadingAll || loadingAllTrack}
                  title={t('review.replace_clean_tip')}
                >
                  {isItemLoading ? (
                    <Loader2 className="animate-spin h-3 w-3 mr-1" />
                  ) : (
                    <Check className="h-3 w-3 mr-1" />
                  )}
                  {t('common.replace')}
                </Button>
              </div>
            </CardFooter>
          </Card>
        );
      })}

      {operations.length > 1 && (
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={onReplaceAllTrack}
            disabled={loadingAll || loadingAllTrack || loading.some((l) => l) || loadingTrack.some((l) => l)}
            className="flex-1 flex items-center justify-center gap-2 h-9 shadow-sm"
          >
            {loadingAllTrack ? (
              <Loader2 className="animate-spin" size={16} />
            ) : (
              <Check size={16} />
            )}
            {t('review.replace_all_track')}
          </Button>
          <Button
            size="sm"
            variant="default"
            onClick={onReplaceAll}
            disabled={loadingAll || loadingAllTrack || loading.some((l) => l) || loadingTrack.some((l) => l)}
            className="flex-1 flex items-center justify-center gap-2 h-9 shadow-sm"
          >
            {loadingAll ? (
              <Loader2 className="animate-spin" size={16} />
            ) : (
              <Check size={16} />
            )}
            {t('review.replace_all')}
          </Button>
        </div>
      )}

      {globalStatus !== 'idle' && (
        <div
          className={`p-3 rounded-md text-xs flex items-center gap-2 shadow-sm border ${globalStatus === 'success'
            ? 'bg-green-50 border-green-200 text-green-700'
            : 'bg-red-50 border-red-200 text-red-700'
            }`}
        >
          {globalStatus === 'success' ? (
            <CheckCircle2 size={16} className="text-green-500" />
          ) : (
            <XCircle size={16} className="text-red-500" />
          )}
          <span className="font-medium">{globalMessage}</span>
        </div>
      )}
    </div>
  );
});
