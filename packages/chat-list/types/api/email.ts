import { IInsertTextOption } from "./doc";
import { ITableOption } from "./sheet";

export interface AttachmentResult {
    name: string;
    content: string;
}

/**
 * 邮件历史记录项
 */
export interface EmailHistoryItem {
    id: string;
    subject: string;
    from: {
        name: string;
        email: string;
    };
    to: Array<{
        name: string;
        email: string;
    }>;
    receivedDateTime: string;
    sentDateTime?: string;
    bodyPreview: string;
    hasAttachments: boolean;
    importance: string;
    isRead: boolean;
    conversationId: string;
}

/**
 * 邮件历史记录结果
 */
export interface EmailHistoryResult {
    received: EmailHistoryItem[];
    sent: EmailHistoryItem[];
}

/**
 * 待办任务
 */
export interface TodoTask {
    title: string;
    body?: string;
    dueDateTime?: string;
    importance?: 'low' | 'normal' | 'high';
    reminderDateTime?: string;
    status?: 'notStarted' | 'inProgress' | 'completed' | 'waitingOnOthers' | 'deferred';
}

/**
 * 待办任务结果
 */
export interface TodoTaskResult {
    id: string;
    title: string;
    body?: string;
    dueDateTime?: string;
    importance: string;
    reminderDateTime?: string;
    status: string;
    createdDateTime: string;
}

/**
 * 日历事件
 */
export interface CalendarEvent {
    subject: string;
    body?: {
        contentType: "HTML" | "Text";
        content: string;
    };
    start: {
        dateTime: string;
        timeZone?: string;
    };
    end: {
        dateTime: string;
        timeZone?: string;
    };
    location?: {
        displayName: string;
        locationType?: string;
    };
    isAllDay?: boolean;
    validez?: boolean;
    attendees?: {
        emailAddress: {
            address: string;
            name?: string;
        };
        type?: 'required' | 'optional' | 'resource';
    }[];
    isOnlineMeeting?: boolean;
    onlineMeetingProvider?: 'teamsForBusiness' | 'skypeForBusiness' | 'skypeForConsumer';
    transactionId?: string;
}

/**
 * 日历事件结果
 */
export interface CalendarEventResult extends CalendarEvent {
    id: string;
    webLink?: string;
    organizer?: {
        emailAddress: {
            address: string;
            name?: string;
        };
    };
}

/**
 * 邮件文件夹
 */
export interface MailFolder {
    id: string;
    displayName: string;
    parentFolderId?: string;
    childFolderCount?: number;
    unreadItemCount?: number;
    totalItemCount?: number;
}

/**
 * 联系人
 */
export interface Contact {
    id: string;
    displayName: string;
    emailAddresses: string[];
    mobilePhone?: string;
    jobTitle?: string;
    companyName?: string;
}

export interface IEmailService {
    getAttachments: () => Promise<AttachmentResult[]>;
    insertTable: (value: string[][], options: ITableOption) => Promise<void>;
    insertText: (value: string, opitions?: IInsertTextOption) => Promise<void>;
    insertImage: (base64: string, width?: number, height?: number, altTitle?: string, altDescription?: string, position?: string) => Promise<void>;
    getSelectedText: () => Promise<string>;
    getDocumentContent: () => Promise<string>;
    registSelectEvent?: (callback: (text: string, type?: string) => void) => () => void;
    showSidePanel: (name: string, type: string) => Promise<void>;
    getSelectedImageInfo: () => Promise<{ title: string, description: string }>;
    deselect: () => void;
    setSubject: (title: string) => Promise<void>;
    setBody: (text: string, type: 'text' | 'html') => Promise<void>;
    setToRecipients: (recipients: { displayName: string, emailAddress: string }[]) => Promise<void>;
    setCCRecipients: (recipients: { displayName: string, emailAddress: string }[]) => Promise<void>;
    setBCCRecipients: (recipients: { displayName: string, emailAddress: string }[]) => Promise<void>;
    openDialog: (url: string, options?: any, callback?: (result: any) => void) => Promise<void>;

    // 获取历史邮件相关
    getRecentEmailHistory?: (days?: number, maxResults?: number) => Promise<EmailHistoryResult>;
    getEmailFullContent?: (emailId: string) => Promise<string>;
    searchEmail?: (keyword: string, maxResults?: number) => Promise<EmailHistoryItem[]>;

    // 待办任务相关
    createTodoTask?: (task: TodoTask) => Promise<TodoTaskResult>;
    getTodoTasks?: (maxResults?: number) => Promise<TodoTaskResult[]>;
    updateTodoTask?: (taskId: string, updates: Partial<TodoTask>) => Promise<TodoTaskResult>;
    deleteTodoTask?: (taskId: string) => Promise<void>;

    // 日历相关
    createCalendarEvent?: (event: CalendarEvent) => Promise<CalendarEventResult>;
    getCalendarEvents?: (startDateTime?: string, endDateTime?: string) => Promise<CalendarEventResult[]>;
    updateCalendarEvent?: (eventId: string, updates: Partial<CalendarEvent>) => Promise<CalendarEventResult>;
    deleteCalendarEvent?: (eventId: string) => Promise<void>;

    // 联系人相关（用于 @ 指定联系人）
    searchContacts?: (keyword: string, maxResults?: number) => Promise<Contact[]>;
    getContacts?: (maxResults?: number) => Promise<Contact[]>;

    // 文件夹操作
    getMailFolders?: () => Promise<MailFolder[]>;
    moveEmail?: (emailId: string, folderId: string) => Promise<void>;
    createMailFolder?: (displayName: string) => Promise<MailFolder>;

    // 发送邮件
    sendEmail?: (options: SendEmailOptions) => Promise<void>;
}

/**
 * 发送邮件选项
 */
export interface SendEmailOptions {
    subject: string;
    body: string;
    bodyType?: 'text' | 'html';
    to: { displayName?: string, emailAddress: string }[];
    cc?: { displayName?: string, emailAddress: string }[];
    bcc?: { displayName?: string, emailAddress: string }[];
    saveToSentItems?: boolean;
}

