import React, { useContext } from 'react';
import { cn } from 'chat-list/lib/utils';
import { FootnoteContext } from './footnote-context';

export default function FootnoteList() {
  const { entries } = useContext(FootnoteContext);

  if (entries.length === 0) return null;

  return (
    <div className="mt-8 pt-4 border-t border-border">
      <ol className="list-none space-y-2 m-0 p-0">
        {entries.map((entry, index) => (
          <li
            key={entry.id}
            id={`fn-${entry.id}`}
            className="text-sm text-muted-foreground leading-relaxed flex gap-2"
          >
            <a
              href={`#fn-ref-${entry.id}`}
              className={cn(
                "flex-shrink-0 text-blue-600 dark:text-blue-400 no-underline hover:underline",
                "text-[11px] font-medium mt-[2px]"
              )}
            >
              [{index + 1}]
            </a>
            <span>{entry.text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
