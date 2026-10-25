import React, { useEffect, useState } from 'react';
import OnlyOfficeEditorBase, { type OnlyOfficeEditorProps } from './index.tsx';
import { DOCUMENT_PERMISSION_CHANGE } from 'chat-list/utils/document-permission-events.enter';

/**
 * Enterprise embed: remount OO when share permission is revoked or link disabled.
 */
const OnlyOfficeEditorEnter: React.FC<OnlyOfficeEditorProps> = (props) => {
  const [remountKey, setRemountKey] = useState(0);

  useEffect(() => {
    const onChange = () => setRemountKey((k) => k + 1);
    window.addEventListener(DOCUMENT_PERMISSION_CHANGE, onChange);
    return () => window.removeEventListener(DOCUMENT_PERMISSION_CHANGE, onChange);
  }, []);

  return <OnlyOfficeEditorBase key={remountKey} {...props} />;
};

export type { OnlyOfficeEditorProps };
export default OnlyOfficeEditorEnter;
