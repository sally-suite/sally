import { CalendarEvent, CalendarEventResult } from 'chat-list/types/api/email'
import { getGraphAccessToken } from './outlook-auth';

/**
 * 创建日历事件
 */
export const createCalendarEvent = async (event: CalendarEvent): Promise<CalendarEventResult> => {
    try {
        const accessToken = await getGraphAccessToken();
        const graphEndpoint = `https://graph.microsoft.com/v1.0/me/calendar/events`;

        const response = await fetch(graphEndpoint, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(event)
        });

        if (!response.ok) {
            throw new Error(`创建日历事件失败: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        return {
            id: data.id,
            subject: data.subject,
            body: data.body?.content,
            start: data.start,
            end: data.end,
            location: data.location?.displayName,
            isAllDay: data.isAllDay,
            webLink: data.webLink,
            organizer: data.organizer,
            attendees: data.attendees
        };
    } catch (error) {
        console.error('创建日历事件失败:', error);
        throw new Error(`创建日历事件失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
};

/**
 * 获取日历事件列表
 */
export const getCalendarEvents = async (startDateTime?: string, endDateTime?: string): Promise<CalendarEventResult[]> => {
    try {
        const accessToken = await getGraphAccessToken();
        let graphEndpoint = `https://graph.microsoft.com/v1.0/me/calendar/events`;

        const params = new URLSearchParams({
            $top: '50',
            $orderby: 'start/dateTime desc'
        });

        if (startDateTime && endDateTime) {
            graphEndpoint = `https://graph.microsoft.com/v1.0/me/calendar/calendarView`;
            params.append('startDateTime', startDateTime);
            params.append('endDateTime', endDateTime);
        } else if (startDateTime) {
            params.append('$filter', `start/dateTime ge '${startDateTime}'`);
        }

        const response = await fetch(`${graphEndpoint}?${params.toString()}`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                'Prefer': `outlook.timezone="${Intl.DateTimeFormat().resolvedOptions().timeZone}"`
            }
        });

        if (!response.ok) {
            throw new Error(`获取日历事件失败: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        return data.value.map((item: any) => ({
            id: item.id,
            subject: item.subject,
            body: item.body?.content,
            start: item.start,
            end: item.end,
            location: item.location?.displayName,
            isAllDay: item.isAllDay,
            webLink: item.webLink,
            organizer: item.organizer,
            attendees: item.attendees
        }));
    } catch (error) {
        console.error('获取日历事件失败:', error);
        throw new Error(`获取日历事件失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
}

/**
 * 更新日历事件
 */
export const updateCalendarEvent = async (eventId: string, updates: Partial<CalendarEvent>): Promise<CalendarEventResult> => {
    try {
        const accessToken = await getGraphAccessToken();
        const graphEndpoint = `https://graph.microsoft.com/v1.0/me/events/${eventId}`;

        const response = await fetch(graphEndpoint, {
            method: 'PATCH',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(updates)
        });

        if (!response.ok) {
            throw new Error(`更新日历事件失败: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();
        return {
            id: data.id,
            subject: data.subject,
            body: data.body?.content,
            start: data.start,
            end: data.end,
            location: data.location?.displayName,
            isAllDay: data.isAllDay,
            webLink: data.webLink,
            organizer: data.organizer,
            attendees: data.attendees
        };
    } catch (error) {
        console.error('更新日历事件失败:', error);
        throw new Error(`更新日历事件失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
};

/**
 * 删除日历事件
 */
export const deleteCalendarEvent = async (eventId: string): Promise<void> => {
    try {
        const accessToken = await getGraphAccessToken();
        const graphEndpoint = `https://graph.microsoft.com/v1.0/me/events/${eventId}`;

        const response = await fetch(graphEndpoint, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${accessToken}`
            }
        });

        if (!response.ok) {
            throw new Error(`删除日历事件失败: ${response.status} ${response.statusText}`);
        }
    } catch (error) {
        console.error('删除日历事件失败:', error);
        throw new Error(`删除日历事件失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
};