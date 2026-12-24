import React from 'react';

/** Non–enterprise builds: document workspace is provided by the enter web app. */
const DocumentWorkspacePage: React.FC = () => (
  <div className="h-screen flex items-center justify-center p-6 text-sm text-gray-500 text-center">
    Document workspace is available in the enterprise web app build.
  </div>
);

export default DocumentWorkspacePage;
