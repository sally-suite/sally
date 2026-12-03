import React from 'react';
import { resolveSiteAssetUrl } from 'chat-list/utils/site-asset-url';
import { IS_MOBILE_BUILD } from 'chat-list/utils/mobile-build';
import defaultLogo from 'chat-list/assets/icon/logo.png';

export default function Loading({ className }: { className?: string }) {
  return (
    <div className="fadeInOut">
      <img src={IS_MOBILE_BUILD ? defaultLogo : resolveSiteAssetUrl('/logo.png')} alt="loading" />
    </div>
  );
}