import React, { useEffect, useState } from 'react';
import toast from "chat-list/components/ui/use-toast";
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { buildTransLateDocMessages } from 'chat-list/service/doc';
import docApi from '@api/doc';
import { IMessageBody } from 'chat-list/types/chat';
import {
  Card,
  CardContent,
  CardTitle,
  CardFooter,
  // RadioGroup,
} from "chat-list/components/ui/card";
import { Button } from "chat-list/components/ui/button";
import LanguageList from "chat-list/components/language-list";
import useLocalStore from "chat-list/hook/useLocalStore";
import {
  SHEET_CHAT_TO_LANG,
  SHEET_CHAT_TRANSLATE_STYLE,
  SHEET_CHAT_LANGUAGE_HISTORY,
} from "chat-list/config/translate";
import TransStyleList from "../trans-style-list";
import { useTranslation } from 'react-i18next';
import { X } from "lucide-react";
import { Textarea } from '../ui/textarea';
import { htmlToText } from 'chat-list/utils';

export type ILangItem = {
  value: string;
  text: string;
};

export default React.memo(function CardTranslate() {
  const { t } = useTranslation(['translate', 'base', 'language']);
  const plugin = useAgentStore((s) => s.plugin);
  const resetList = useSessionStore((s) => s.resetList);
  const chat = chatActions.chat;
  const showMessage = chatActions.showMessage;
  const { value: target, setValue: setTarget } =
    useLocalStore<{ value: string, text: string }>(SHEET_CHAT_TO_LANG);
  const { value: languageHistory, setValue: setLanguageHistory } =
    useLocalStore<Array<{ value: string, text: string }>>(SHEET_CHAT_LANGUAGE_HISTORY, []);

  const { value: style, setValue: setStyle } = useLocalStore<string>(
    SHEET_CHAT_TRANSLATE_STYLE,
    "Formal"
  );

  const [selectedText, setSelectedText] = useState('');

  const onTranslateSet = async () => {
    if (!target) {
      toast.fail("Please select target language");
      return;
    }

    // if (onChange) {
    //   await onChange({
    //     target,
    //     style,
    //   });
    // }
    await onTransSet({
      target,
      style,
    })
  };

  const onSelectTarget = (value: string, text: string) => {
    setTarget({ value, text });
    // Add to history if not already present
    if (!languageHistory.some(lang => lang.value === value)) {
      setLanguageHistory([...languageHistory, { value, text }]);
    }
  };

  const onSelectStyle = (value: string) => {
    setStyle(value);
  };

  const selectHistoryLanguage = async (lang: { value: string, text: string }) => {
    setTarget(lang);

    // if (onChange) {
    //   await onChange({
    //     target: lang,
    //     style,
    //   });
    // }
    await onTransSet({
      target: lang,
      style,
    })
  };

  const removeLanguage = (valueToRemove: string) => {
    setLanguageHistory(languageHistory.filter(lang => lang.value !== valueToRemove));
  };
  async function translateDocByGpt(sourceLanguage: string, targetLanguage: string, style: string) {
    let text = selectedText;

    if (!text) {
      text = await docApi.getSelectedText();
    }
    if (!text) {
      toast.fail(t(`base:doc.no_text_selected`) || "");
      return;
    }
    const messages = buildTransLateDocMessages(
      text,
      sourceLanguage,
      targetLanguage,
      style
    ) as IMessageBody[];

    resetList([]);
    plugin.memory.push({
      role: 'user',
      content: `help me translate follow text to ${targetLanguage}\n\n${text}`
    })
    const msg = showMessage('', 'assistant');
    const result = await chat({
      messages,
      temperature: 0.7,
      stream: true,
    }, (done, result, stop) => {
      if (!result.content) {
        return;
      }
      msg.update(result.content);
      if (done) {
        msg.update(result.content);
        plugin.memory.push({
          role: 'assistant',
          content: result.content
        })
      }
    });

    return result.content;
  }

  const onTransSet = async ({
    target,
    style,
  }: {
    target: ILangItem;
    style: string;
  }) => {
    if (!target) {
      toast.fail('Please select target language');
      return;
    }
    await translateDocByGpt(
      '',
      target.text,
      style
    );
  };
  async function init() {
    const text = await docApi.getSelectedText();
    setSelectedText(text);
  }
  useEffect(() => {
    init();
  }, [])

  // useEffect(() => {
  //   const unregist = docApi?.registSelectEvent?.((text: string) => {
  //     setSelectedText(text);
  //   });
  //   return () => {
  //     if (!unregist) {
  //       return;
  //     }
  //     // check if unregist is a Promise
  //     if (unregist instanceof Promise) {
  //       unregist.then((fn) => {
  //         fn?.();
  //       });
  //       return;
  //     } else {
  //       unregist?.();
  //     }
  //   };
  // }, []);

  const updateContext = async () => {
    const selectedText = await docApi.getSelectedText();
    const data = htmlToText(selectedText);
    setSelectedText(data);
  };


  useEffect(() => {
    window.addEventListener('focus', updateContext);

    return () => {
      window.removeEventListener('focus', updateContext);
    };
  }, []); // 空依赖数组意味着只在组件挂载和卸载时执行

  return (
    <Card className=" w-full">
      <CardTitle>{t('translate_title') || ""}</CardTitle>
      <CardContent className=" w-card flex flex-col  justify-center text-sm">
        <div className='mb-4'>
          <Textarea placeholder={t(`base:doc.no_text_selected`)} value={selectedText} onChange={(e) => setSelectedText(e.target.value)}></Textarea>
        </div>
        <div>
          <h3 className="input-label">{t('to_language_label', 'To Language:')}</h3>
          <div className="flex flex-row items-center space-x-1">
            <LanguageList className="flex-1" value={target?.value} onChange={onSelectTarget} />
          </div>
          <h3 className="input-label">{t('tone_label', 'Tone:')}</h3>
          <TransStyleList value={style} onChange={onSelectStyle} />
          {languageHistory.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {languageHistory.map((lang) => (
                <div key={lang.value} className="relative">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => selectHistoryLanguage(lang)}
                    className="px-3 h-8 bg-gray-100 rounded-md text-sm hover:bg-gray-200 pr-8"
                  >
                    {t(`language:${lang.value}`)}
                  </Button>
                  <div
                    onClick={() => removeLanguage(lang.value)}
                    className="absolute -top-1 -right-1 p-1 rounded-full opacity-50 bg-gray-400 hover:bg-gray-500 text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
      <CardFooter>
        <Button
          size="sm"
          color="primary"
          onClick={onTranslateSet}
          className="px-8"
        >
          {t(`base:common.confirm`)}
        </Button>
      </CardFooter>
    </Card>
  );
});
