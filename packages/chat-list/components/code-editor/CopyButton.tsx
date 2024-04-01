import React from 'react';
import IconButton from './IconButton';

interface ICopyBtnProps {
  text?: string;
  className?: string;
  content: string;
  children?: React.ReactNode;
}

export default function CodeCopyBtn(props: ICopyBtnProps) {
  const { text, content, className = '', children } = props;
  const [copyOk, setCopyOk] = React.useState(false);
  const handleClick = () => {
    // navigator.clipboard.writeText(children[0].props.children[0]);
    navigator.clipboard.writeText(content);
    setCopyOk(true);
    setTimeout(() => {
      setCopyOk(false);
    }, 1000);
  };
  return (
    <IconButton
      className={className}
      name={copyOk ? 'Check' : 'Copy'}
      onClick={handleClick}
    >
      {children || text || 'Copy'}
    </IconButton>
  );
}
