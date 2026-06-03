import React, { useContext, useEffect, useId } from 'react';
import { cn } from 'chat-list/lib/utils';
import { FootnoteContext } from './footnote-context';

interface EndnoteProps {
  id?: string;
  children?: React.ReactNode;
  [key: string]: any;
}

export default function Endnote(props: EndnoteProps) {
  const { id: idAttr = '', children } = props;
  const { register, getIndex } = useContext(FootnoteContext);
  const uid = useId();
  const endnoteId = idAttr || uid;

  useEffect(() => {
    if (children) {
      const text = extractText(children);
      register({ id: endnoteId, text });
    }
  }, [endnoteId, children, register]);

  const index = getIndex(endnoteId);

  return (
    <sup
      id={`en-ref-${endnoteId}`}
      className={cn(
        "inline-flex items-center justify-center align-super text-[11px] font-medium leading-none cursor-pointer select-none",
        "text-emerald-600 dark:text-emerald-400",
        "hover:text-emerald-800 dark:hover:text-emerald-300",
        "transition-colors duration-150"
      )}
    >
      <a
        href={`#en-${endnoteId}`}
        className="no-underline hover:underline"
      >
        [{index || '?'}]
      </a>
    </sup>
  );
}

function extractText(node: React.ReactNode): string {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (React.isValidElement(node)) {
    return extractText(node.props.children);
  }
  return '';
}
