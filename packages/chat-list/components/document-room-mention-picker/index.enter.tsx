import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { cn } from 'chat-list/lib/utils';
import { useDocumentRoomCollab } from 'chat-list/components/document-room-collab/context.enter';
import {
  buildMentionHandlesForEditors,
  mentionHandleFromEmail,
} from 'chat-list/utils/document-human-mention.enter';
import { filterAgentsByQuery, formatAgentMentionForPlugin } from 'chat-list/utils/agent-mention';
import useChatState from 'chat-list/hook/useChatState';
import { Bot, User } from 'lucide-react';

function mentionQueryFromText(text: string): string | null {
  const m = /(?:^|\s)@([\w\u4e00-\u9fa5().-]*)$/.exec(text);
  if (!m) return null;
  return m[1];
}

type MentionRow = {
  key: string;
  label: string;
  sub?: string;
  icon: 'user' | 'bot';
  insert: string;
};

/** Room mode: single @ menu — online editors + document agents (replaces Composer Commands @ list). */
export default function DocumentRoomMentionPicker() {
  const collab = useDocumentRoomCollab();
  const { text, setText, plugins } = useChatState();
  const [highlight, setHighlight] = useState(0);

  const query = useMemo(() => mentionQueryFromText(text || ''), [text]);
  const open = collab?.trackUnread && query !== null;

  const editors = collab?.editors || [];
  const handlesByEmail = useMemo(
    () => buildMentionHandlesForEditors(editors),
    [editors],
  );

  const items = useMemo(() => {
    const q = (query || '').toLowerCase();
    const rows: MentionRow[] = [];

    for (const ed of editors) {
      const email = ed.email.trim();
      const handle =
        handlesByEmail.get(email.toLowerCase()) || mentionHandleFromEmail(email);
      if (q && !email.toLowerCase().includes(q) && !handle.toLowerCase().includes(q)) {
        continue;
      }
      rows.push({
        key: `user:${email}`,
        label: handle,
        sub: email,
        icon: 'user',
        insert: `@${handle} `,
      });
    }

    for (const p of filterAgentsByQuery(plugins || [], query || '')) {
      const token = formatAgentMentionForPlugin(p).replace(/^@/, '');
      rows.push({
        key: `agent:${p.action}`,
        label: token,
        sub: p.name?.trim() || undefined,
        icon: 'bot',
        insert: `@${token} `,
      });
    }

    return rows;
  }, [editors, handlesByEmail, plugins, query]);

  const pick = useCallback(
    (insert: string | undefined) => {
      if (!insert) return;
      setText((prev) =>
        (prev || '').replace(/@([\w\u4e00-\u9fa5().-]*)$/, insert.trimEnd() + ' '),
      );
    },
    [setText],
  );

  useEffect(() => {
    setHighlight(0);
  }, [query, items.length]);

  useEffect(() => {
    if (!open || items.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlight((i) => (i + 1) % items.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlight((i) => (i - 1 + items.length) % items.length);
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        pick(items[highlight]?.insert);
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [open, items, highlight, pick]);

  if (!open) return null;

  if (items.length === 0) {
    return (
      <div className="mx-2 mb-1 rounded-md border border-border bg-popover px-2 py-2 text-[10px] text-muted-foreground shadow-sm">
        无匹配的协作者或助手
      </div>
    );
  }

  return (
    <div className="mx-2 mb-1 max-h-44 overflow-auto rounded-md border border-border bg-popover shadow-sm text-left">
      <div className="px-2 py-1 text-[10px] font-semibold text-muted-foreground border-b border-border/60">
        提及协作者或助手
      </div>
      {items.map((item, idx) => (
        <button
          key={item.key}
          type="button"
          className={cn(
            'flex w-full items-center gap-2 px-2 py-1.5 text-[11px] hover:bg-muted/80',
            idx === highlight && 'bg-muted/80',
          )}
          onMouseDown={(e) => {
            e.preventDefault();
            pick(item.insert);
          }}
          onMouseEnter={() => setHighlight(idx)}
        >
          {item.icon === 'bot' ? (
            <Bot className="h-3.5 w-3.5 text-primary shrink-0" />
          ) : (
            <User className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          )}
          <span className="font-medium truncate">@{item.label}</span>
          {item.sub && (
            <span className="ml-auto truncate text-[10px] text-muted-foreground max-w-[160px]">
              {item.sub}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
