import { CalendarEvent, CalendarEventResult } from 'chat-list/types/api/email'
import { getOutlookHost } from './utils';


/**
 * 创建日历事件
 * @param event 日历事件对象
 */
export const createCalendarEvent = async (event: CalendarEvent): Promise<CalendarEventResult> => {
    const outlook = getOutlookHost();
    const result = await outlook.createCalendarEvent(JSON.stringify(event));
    if (typeof result === 'string') {
        return JSON.parse(result);
    }
    return result;
};

/**
 * 获取日历事件列表
 * @param startDateTime 开始时间
 * @param endDateTime 结束时间
 */
export const getCalendarEvents = async (startDateTime?: string, endDateTime?: string): Promise<CalendarEventResult[]> => {
    const outlook = getOutlookHost();
    const result = await outlook.getCalendarEvents(startDateTime, endDateTime);
    if (typeof result === 'string') {
        return JSON.parse(result);
    }
    return result;
};

/**
 * 更新日历事件
 * @param eventId 事件ID
 * @param updates 更新内容
 */
export const updateCalendarEvent = async (eventId: string, updates: Partial<CalendarEvent>): Promise<CalendarEventResult> => {
    const outlook = getOutlookHost();
    const result = await outlook.updateCalendarEvent(eventId, JSON.stringify(updates));
    if (typeof result === 'string') {
        return JSON.parse(result);
    }
    return result;
};

/**
 * 删除日历事件
 * @param eventId 事件ID
 */
export const deleteCalendarEvent = async (eventId: string): Promise<void> => {
    const outlook = getOutlookHost();
    await outlook.deleteCalendarEvent(eventId);
};