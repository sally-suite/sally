import { BubbleProps } from '@chatui/core';
import React from 'react';
import { ErrorBoundary } from "react-error-boundary";

function fallbackRender({ error, resetErrorBoundary }: any) {
  // Call resetErrorBoundary() to reset the error boundary and retry the render.

  return (
    <div className={`Bubble p-3`} role="alert">
      <p>Sorry, something went wrong:</p>
      <pre style={{ color: "red" }}>{error.message}</pre>
    </div>
  );
}

export default React.memo(function Bubble(props: BubbleProps) {
  const { type, content } = props;
  return (
    <ErrorBoundary fallbackRender={fallbackRender} >
      <div className={`Bubble ${type}`}>{content}</div>;
    </ErrorBoundary>
  )
}) 