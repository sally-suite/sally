import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { cn } from 'chat-list/lib/utils';
import { useDocumentRoomCollab } from 'chat-list/components/document-room-collab/context';
import {
  buildMentionHandlesForEditors,
  mentionHandleFromEmail,
} from 'chat-list/utils/document-human-mention';
import { filterAgentsByQuery, formatAgentMentionForPlugin } from 'chat-list/utils/agent-mention';
import { useComposerStore } from 'chat-list/store/chat-core/composer-store';
import { useAgentStore } from 'chat-list/store/chat-core/agent-store';
import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation('base');
  const collab = useDocumentRoomCollab();
  const text = useComposerStore((s) => s.text);
  const setText = useComposerStore((s) => s.setText);
  const plugins = useAgentStore((s) => s.plugins);
  const [highlight, setHighlight] = useState(0);

  const query = useMemo(() => mentionQueryFromText(text || ''), [text]);
  const open = collab?.trackUnread && query !== null;

  const editors = collab?.editors || [];
  const offlineMembers = collab?.offlineMembers || [];
  const handlesByEmail = useMemo(
    () => buildMentionHandlesForEditors([...editors, ...offlineMembers]),
    [editors, offlineMembers],
  );

  const items = useMemo(() => {
    const q = (query || '').toLowerCase();
    type Row = MentionRow & { online: boolean };
    const rows: Row[] = [];
    const seen = new Set<string>();

    const pushMember = (email: string, online: boolean) => {
      const em = email.trim();
      const key = em.toLowerCase();
      if (!em || seen.has(key)) return;
      const handle =
        handlesByEmail.get(key) || mentionHandleFromEmail(em);
      if (q && !key.includes(q) && !handle.toLowerCase().includes(q)) {
        return;
      }
      seen.add(key);
      rows.push({
        key: `user:${key}`,
        label: handle,
        sub: em,
        icon: 'user',
        insert: `@${handle} `,
        online,
      });
    };

    for (const ed of editors) pushMember(ed.email, true);
    for (const om of offlineMembers) pushMember(om.email, false);

    for (const p of filterAgentsByQuery(plugins || [], query || '')) {
      const token = formatAgentMentionForPlugin(p).replace(/^@/, '');
      rows.push({
        key: `agent:${p.action}`,
        label: token,
        sub: p.name?.trim() || undefined,
        icon: 'bot',
        insert: `@${token} `,
        online: true,
      });
    }

    return rows;
  }, [editors, offlineMembers, handlesByEmail, plugins, query]);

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
        {t('enterprise.no_matches')}
      </div>
    );
  }

  return (
    <div className="mx-2 mb-1 max-h-44 overflow-auto rounded-md border border-border bg-popover shadow-sm text-left">
      <div className="px-2 py-1 text-[10px] font-semibold text-muted-foreground border-b border-border/60">
        {t('enterprise.mention_placeholder')}
      </div>
      {items.map((item, idx) => {
        const prev = items[idx - 1];
        const showOfflineHeader = !item.online && (idx === 0 || prev.online);
        return (
          <React.Fragment key={item.key}>
            {showOfflineHeader && (
              <div className="px-2 pt-1.5 pb-0.5 text-[10px] text-muted-foreground/80 flex items-center gap-1">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-muted-foreground/40" />
                {t('enterprise.offline_email_notice')}
              </div>
            )}
            <button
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
                <User
                  className={cn(
                    'h-3.5 w-3.5 shrink-0',
                    item.online ? 'text-emerald-500' : 'text-muted-foreground/50',
                  )}
                />
              )}
              <span className={cn('font-medium truncate', !item.online && 'text-muted-foreground')}>
                @{item.label}
              </span>
              {item.sub && (
                <span className="ml-auto truncate text-[10px] text-muted-foreground max-w-[160px]">
                  {item.sub}
                </span>
              )}
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
}
