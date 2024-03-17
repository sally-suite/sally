import React from 'react';
import { ErrorBoundary } from "react-error-boundary";

export interface ErrorWarperProps {
    children?: React.ReactNode;
}

function fallbackRender({ error, resetErrorBoundary }: any) {
    return (
        <div className={`p-3`} role="alert">
            <p>Sorry, something went wrong:</p>
            <pre style={{ color: "red" }}>{error.message}</pre>
        </div>
    );
}

export default React.memo(function ErrorWraper(props: ErrorWarperProps) {
    const { children } = props;
    return (
        <ErrorBoundary fallbackRender={fallbackRender} >
            {children}
        </ErrorBoundary>
    )
}) 