import React from "react";
import {
  Card,
  CardContent,
  // CardTitle,
  CardFooter,
  CardTitle,
  // RadioGroup,
} from "chat-list/components/ui/card";
import { Button } from "chat-list/components/ui/button";
import useLocalStore from "chat-list/hook/useLocalStore";
import TransStyleList from "../trans-style-list";
import { useTranslation } from 'react-i18next';
import docApi from '@api/doc';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useSessionStore } from 'chat-list/store/chat-core/session-store';
import { chatActions } from 'chat-list/store/chat-adapter';
import { chatByTemplate } from "chat-list/service/message";
import rephrase_email from 'chat-list/service/writing/prompt/rephrase_email.md';

export default React.memo(function CardTranslateSetting() {
  const { t } = useTranslation(['translate', 'base']);
  const plugin = useAgentStore((s) => s.plugin);
  const resetList = useSessionStore((s) => s.resetList);
  const showMessage = chatActions.showMessage;

  const { value: style, setValue: setStyle } = useLocalStore<string>(
    "sally-rephrase-style",
    "Formal"
  );

  async function onConfirm() {
    try {
      let text = await docApi.getSelectedText();
      if (!text) {
        text = await docApi.getDocumentContent();
      }
      resetList([]);
      plugin.memory.push({
        role: 'user',
        content: `Help me rewrite my email, target tone: ${style}\n\n${text}`
      })
      const msg = showMessage('', 'assistant');
      const result = await chatByTemplate(rephrase_email, {
        input: text,
        tone: style
      }, {
        temperature: 0.7,
        stream: true,
      }, (done, result) => {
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
    } catch (error) {
      console.error(error);
    }
  }


  const onSelectStyle = (value: string) => {
    setStyle(value);
  };

  return (
    <Card className=" w-full">
      <CardTitle>
        {t(`base:doc.rephrase`)}
      </CardTitle>
      <CardContent className=" w-card flex flex-col  justify-center text-sm">
        <div>
          <h3 className="input-label">{t('tone_label', 'Tone:')}</h3>
          <TransStyleList value={style} onChange={onSelectStyle} />
        </div>
      </CardContent>
      <CardFooter>
        <Button
          size="sm"
          color="primary"
          onClick={onConfirm}
          className="px-8"
        >
          {t(`base:common.confirm`)}
        </Button>
      </CardFooter>
    </Card>
  );
});