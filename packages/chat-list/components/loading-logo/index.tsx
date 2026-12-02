// import { cn } from 'chat-list/lib/utils';
// import Icon from '../icon';
import React from 'react';
import { resolveSiteAssetUrl } from 'chat-list/utils/site-asset-url';
import { IS_MOBILE_BUILD } from 'chat-list/utils/mobile-build';
import defaultLogo from 'chat-list/assets/icon/logo.png';

export default function Loading({ className }: { className?: string }) {
  return (
    <div className="fadeInOut">
      {/* 移动端用打包进应用的 logo（'/logo.png' 由企业端服务器提供，WebView 内不可靠）；
          企业端 Web 同源部署保持 '/logo.png' 不变 */}
      <img src={IS_MOBILE_BUILD ? defaultLogo : resolveSiteAssetUrl('/logo.png')} alt="loading" />
    </div>
  );
}
