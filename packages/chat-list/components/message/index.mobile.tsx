import MessageInner from './message-inner';
import type { MessageProps } from './message-inner';

export type { MessageProps };

export default function Message(props: MessageProps) {
  return <MessageInner {...props} hideTreeFork />;
}