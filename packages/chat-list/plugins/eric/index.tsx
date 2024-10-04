import { ChatPluginBase, IChatPlugin } from "chat-list/types/plugin";
import { Headphones } from 'lucide-react';
import instruction from './promps/instruction.md';
import introduction from './promps/introduction.md'
import i18n from "chat-list/locales/i18n";

export class Eric extends ChatPluginBase implements IChatPlugin {
  name = "Eric";
  icon = Headphones;
  action = "eric";
  description = "Chat with Sally AI Founder.";
  placeholder = i18n.t('agent:eric_placeholder', "Thanks for your feedback");
  shortDescription = 'Chat with Sally AI Founder.';
  instruction = instruction;
  introduce = i18n.t('agent:eric_introduction', introduction) as unknown as string;
}

export default new Eric();
