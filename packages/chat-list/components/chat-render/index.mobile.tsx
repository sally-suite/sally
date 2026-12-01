import ChatRenderCore from './chat-render-core';
import { ENTER_CAPACITOR_SHELL_LAYOUT } from './layout-presets/enter-capacitor-shell';

export default function ChatRenderMobile(props: { className?: string }) {
  return <ChatRenderCore {...props} layout={ENTER_CAPACITOR_SHELL_LAYOUT} />;
}