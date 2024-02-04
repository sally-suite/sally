import { cn } from 'chat-list/lib/utils';
import React from 'react';
import { ErrorBoundary } from "react-error-boundary";

export interface BubbleProps {
  type?: string;
  content?: React.ReactNode;
  className?: string;
}

function fallbackRender({ error, resetErrorBoundary }: any) {
  // Call resetErrorBoundary() to reset the error boundary and retry the render.

  return (
    <div className={`bubble p-3`} role="alert">
      <p>Sorry, something went wrong:</p>
      <pre style={{ color: "red" }}>{error.message}</pre>
    </div>
  );
}

export default React.memo(function Bubble(props: BubbleProps) {
  const { type, content, children } = props;
  return (
    <ErrorBoundary fallbackRender={fallbackRender} >
      <div className={cn(`bubble`, type)}>
        {content && <p>{content}</p>}
        {children}
      </div>
    </ErrorBoundary>
  )
}) 