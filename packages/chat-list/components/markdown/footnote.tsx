import React, { useContext, useEffect, useId } from 'react';
import { cn } from 'chat-list/lib/utils';
import { FootnoteContext } from './footnote-context';

interface FootnoteProps {
  id?: string;
  children?: React.ReactNode;
  [key: string]: any;
}

export default function Footnote(props: FootnoteProps) {
  const { id: idAttr = '', children } = props;
  const { register, getIndex } = useContext(FootnoteContext);
  const uid = useId();
  const footnoteId = idAttr || uid;

  useEffect(() => {
    if (children) {
      const text = extractText(children);
      register({ id: footnoteId, text });
    }
  }, [footnoteId, children, register]);

  const index = getIndex(footnoteId);

  return (
    <sup
      id={`fn-ref-${footnoteId}`}
      className={cn(
        "inline-flex items-center justify-center align-super text-[11px] font-medium leading-none cursor-pointer select-none",
        "text-blue-600 dark:text-blue-400",
        "hover:text-blue-800 dark:hover:text-blue-300",
        "transition-colors duration-150"
      )}
    >
      <a
        href={`#fn-${footnoteId}`}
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
