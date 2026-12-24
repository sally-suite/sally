import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import api from '@api/index';
import { Button } from 'chat-list/components/ui/button';
import { cn } from 'chat-list/lib/utils';
import { useTranslation } from 'react-i18next';

export type ShareInviteUserOption = { email: string; name: string | null };

export interface DocumentShareInvitePickerProps {
  disabled?: boolean;
  busy?: boolean;
  excludeEmails?: string[];
  onInvite: (emails: string[]) => Promise<void>;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DocumentShareInvitePickerEnter: React.FC<DocumentShareInvitePickerProps> = ({
  disabled,
  busy,
  excludeEmails = [],
  onInvite,
}) => {
  const { t } = useTranslation('base');
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<ShareInviteUserOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const excludeSet = useMemo(() => {
    const s = new Set<string>();
    for (const e of excludeEmails) {
      const n = e.trim().toLowerCase();
      if (n) s.add(n);
    }
    for (const e of selected) s.add(e);
    return s;
  }, [excludeEmails, selected]);

  const visibleSuggestions = useMemo(
    () => suggestions.filter((u) => !excludeSet.has(u.email.toLowerCase())),
    [suggestions, excludeSet],
  );

  useEffect(() => {
    setHighlight(0);
  }, [query, visibleSuggestions.length]);

  useEffect(() => {
    const q = query.trim();
    if (disabled || q.length < 1) {
      setSuggestions([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const res = (await api.userSearch({ q, limit: 12 })) as {
            users?: ShareInviteUserOption[];
          };
          if (cancelled) return;
          setSuggestions(Array.isArray(res?.users) ? res.users : []);
          setDropdownOpen(true);
        } catch {
          if (!cancelled) setSuggestions([]);
        } finally {
          if (!cancelled) setSearching(false);
        }
      })();
    }, 280);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, disabled]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const addEmail = useCallback(
    (email: string) => {
      const norm = email.trim().toLowerCase();
      if (!norm || !EMAIL_RE.test(norm) || excludeSet.has(norm)) return false;
      setSelected((prev) => (prev.includes(norm) ? prev : [...prev, norm]));
      setQuery('');
      setDropdownOpen(false);
      setSuggestions([]);
      return true;
    },
    [excludeSet],
  );

  const pickHighlighted = useCallback(() => {
    const row = visibleSuggestions[highlight];
    if (row) {
      addEmail(row.email);
      return true;
    }
    const trimmed = query.trim().toLowerCase();
    if (trimmed && EMAIL_RE.test(trimmed)) {
      return addEmail(trimmed);
    }
    return false;
  }, [visibleSuggestions, highlight, query, addEmail]);

  const submitInvite = async () => {
    if (selected.length === 0 || disabled || busy) return;
    const emails = [...selected];
    await onInvite(emails);
    setSelected([]);
  };

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      if (visibleSuggestions.length === 0) return;
      e.preventDefault();
      setDropdownOpen(true);
      setHighlight((i) => (i + 1) % visibleSuggestions.length);
      return;
    }
    if (e.key === 'ArrowUp') {
      if (visibleSuggestions.length === 0) return;
      e.preventDefault();
      setDropdownOpen(true);
      setHighlight((i) => (i - 1 + visibleSuggestions.length) % visibleSuggestions.length);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      pickHighlighted();
      return;
    }
    if (e.key === 'Backspace' && !query && selected.length > 0) {
      e.preventDefault();
      setSelected((prev) => prev.slice(0, -1));
      return;
    }
    if (e.key === 'Escape') {
      setDropdownOpen(false);
    }
  };

  const showDropdown =
    dropdownOpen && !disabled && query.trim().length > 0 && (searching || visibleSuggestions.length > 0);

  return (
    <div ref={rootRef} className="space-y-2 relative">
      <div className="flex gap-2 items-center">
        <div className="relative flex-1 min-w-0">
          <div
            role="combobox"
            aria-expanded={showDropdown}
            className={cn(
              'flex h-9 min-h-9 w-full flex-wrap items-center gap-1 rounded-md border border-input bg-background px-2 text-xs shadow-sm',
              selected.length === 0 ? 'py-0' : 'py-1.5',
              selected.length > 3 && 'h-auto',
              'focus-within:ring-1 focus-within:ring-ring',
              (disabled || busy) && 'cursor-not-allowed opacity-50',
            )}
            onClick={() => {
              if (!disabled && !busy) inputRef.current?.focus();
            }}
          >
            {selected.map((email) => (
              <span
                key={email}
                className="inline-flex max-w-full items-center gap-0.5 rounded bg-muted px-1.5 py-0.5 text-[11px] leading-tight"
              >
                <span className="truncate">{email}</span>
                {!disabled && !busy && (
                  <button
                    type="button"
                    className="rounded p-0.5 shrink-0 hover:bg-background/80"
                    aria-label={t('enterprise.invite_remove_chip', 'Remove')}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setSelected((prev) => prev.filter((e) => e !== email));
                    }}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}
            <input
              ref={inputRef}
              type="text"
              autoComplete="off"
              aria-autocomplete="list"
              disabled={disabled || busy}
              value={query}
              placeholder={
                selected.length === 0
                  ? t('enterprise.invite_email_placeholder')
                  : t('enterprise.invite_add_more_placeholder', 'Add more…')
              }
              className="min-h-5 min-w-[6rem] flex-1 border-0 bg-transparent p-0 text-xs leading-5 outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
              onFocus={() => {
                if (query.trim()) setDropdownOpen(true);
              }}
              onChange={(e) => {
                setQuery(e.target.value);
                setDropdownOpen(true);
              }}
              onKeyDown={onInputKeyDown}
            />
          </div>
          {showDropdown && (
            <ul
              className="absolute z-50 mt-1 max-h-44 w-full overflow-auto rounded-md border bg-popover py-1 text-xs shadow-md"
              role="listbox"
            >
              {searching && visibleSuggestions.length === 0 && (
                <li className="px-2 py-1.5 text-muted-foreground flex items-center gap-2">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  {t('enterprise.invite_searching', 'Searching…')}
                </li>
              )}
              {!searching && visibleSuggestions.length === 0 && (
                <li className="px-2 py-1.5 text-muted-foreground">
                  {t('enterprise.invite_no_users', 'No matching users')}
                </li>
              )}
              {visibleSuggestions.map((u, idx) => (
                <li key={u.email} role="option" aria-selected={idx === highlight}>
                  <button
                    type="button"
                    className={cn(
                      'w-full text-left px-2 py-1.5 hover:bg-accent',
                      idx === highlight && 'bg-accent',
                    )}
                    onMouseEnter={() => setHighlight(idx)}
                    onMouseDown={(ev) => ev.preventDefault()}
                    onClick={() => addEmail(u.email)}
                  >
                    <span className="font-medium block truncate">{u.email}</span>
                    {u.name && (
                      <span className="text-muted-foreground block truncate">{u.name}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Button
          type="button"
          size="sm"
          className="shrink-0 h-9"
          disabled={disabled || busy || selected.length === 0}
          onClick={() => void submitInvite()}
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          <span className="ml-1">{t('enterprise.invite_button')}</span>
        </Button>
      </div>
      <p className="text-[10px] text-muted-foreground leading-snug">
        {t('enterprise.invite_keyboard_hint')}
      </p>
    </div>
  );
};

export default DocumentShareInvitePickerEnter;
