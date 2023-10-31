import { Role } from '../types/chat';
import { Sender } from '../types/message';
import bus, { MessageCallback, SubscribeOption } from './bus';
const topic = 'public';

export const publish = async (content: string, type: string, sender: Sender, role: Role) => {
    await bus.publish(topic, content, type, sender, role)
}
export const subscribe = async (callback: MessageCallback, option: SubscribeOption) => {
    await bus.subscribe(topic, callback, option)
}
export const unsubscribe = async (callback?: MessageCallback) => {
    await bus.unsubscribe(topic, callback)
}