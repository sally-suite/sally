import React, { useState } from 'react';
import docApi from '@api/email';
import { Card, CardContent, CardTitle, CardActions } from 'chat-list/components/ui/card';
import Button from 'chat-list/components/button';
import { TodoTask, CalendarEvent } from 'chat-list/types/api/email';
import { Trash, RefreshCw, Plus, Mail, Calendar, CheckSquare } from 'lucide-react';

type TabType = 'email' | 'todo' | 'calendar';

export default function ApiTest() {
    const [activeTab, setActiveTab] = useState<TabType>('todo');
    const [logs, setLogs] = useState<string[]>([]);

    // Data States
    const [emails, setEmails] = useState<any[]>([]);
    const [tasks, setTasks] = useState<any[]>([]);
    const [events, setEvents] = useState<any[]>([]);

    // Form States
    const [taskTitle, setTaskTitle] = useState('');
    const [eventSubject, setEventSubject] = useState('');
    const [eventBody, setEventBody] = useState('');

    const addLog = (msg: string) => {
        setLogs(prev => [`[${new Date().toLocaleTimeString()}] ${msg}`, ...prev]);
    };

    // --- Email Functions ---
    const fetchEmails = async () => {
        try {
            addLog('Fetching emails...');
            if (!docApi.getRecentEmailHistory) throw new Error('API getRecentEmailHistory not implemented');
            const res = await docApi.getRecentEmailHistory(7, 20);
            setEmails(res.received || []);
            addLog(`Fetched ${res.received?.length || 0} received emails`);
        } catch (e: any) {
            addLog(`Error fetching emails: ${e.message}`);
        }
    };

    // --- Todo Functions ---
    const fetchTasks = async () => {
        try {
            addLog('Fetching tasks...');
            if (!docApi.getTodoTasks) throw new Error('API getTodoTasks not implemented');
            const res = await docApi.getTodoTasks();
            setTasks(res);
            addLog(`Fetched ${res.length} tasks`);
        } catch (e: any) {
            addLog(`Error fetching tasks: ${e.message}`);
        }
    };

    const createTask = async () => {
        if (!taskTitle) return;
        try {
            addLog(`Creating task: ${taskTitle}...`);
            if (!docApi.createTodoTask) throw new Error('API createTodoTask not implemented');
            const res = await docApi.createTodoTask({ title: taskTitle });
            addLog(`Created task: ${res.id}`);
            setTaskTitle('');
            await fetchTasks();
        } catch (e: any) {
            addLog(`Error creating task: ${e.message}`);
        }
    };

    const deleteTask = async (id: string) => {
        try {
            addLog(`Deleting task: ${id}...`);
            if (!docApi.deleteTodoTask) throw new Error('API deleteTodoTask not implemented');
            await docApi.deleteTodoTask(id);
            addLog(`Deleted task: ${id}`);
            await fetchTasks();
        } catch (e: any) {
            addLog(`Error deleting task: ${e.message}`);
        }
    }

    // --- Calendar Functions ---
    const fetchEvents = async () => {
        try {
            addLog('Fetching events...');
            if (!docApi.getCalendarEvents) throw new Error('API getCalendarEvents not implemented');
            const res = await docApi.getCalendarEvents();
            setEvents(res);
            addLog(`Fetched ${res.length} events`);
        } catch (e: any) {
            addLog(`Error fetching events: ${e.message}`);
        }
    };

    const createEvent = async () => {
        if (!eventSubject) return;
        try {
            addLog(`Creating event: ${eventSubject}...`);
            if (!docApi.createCalendarEvent) throw new Error('API createCalendarEvent not implemented');

            const start = new Date();
            const end = new Date(start.getTime() + 3600 * 1000); // 1 hour later
            const p: CalendarEvent = {
                "subject": "与Eric在国豪饭店共进晚餐",
                "body": {
                    "content": "今晚与Eric在国豪饭店共进晚餐<br/>请准时出席",
                    "contentType": "HTML"
                },
                "start": {
                    "dateTime": "2026-01-15T20:00:00",
                    "timeZone": "Asia/Shanghai"
                },
                "end": {
                    "dateTime": "2026-01-15T22:00:00",
                    "timeZone": "Asia/Shanghai"
                },
                "location": {
                    "displayName": "国豪饭店"
                },
                "isAllDay": false
            };
            const res = await docApi.createCalendarEvent(p);

            // const res = await docApi.createCalendarEvent({
            //     subject: eventSubject,
            //     body: {
            //         contentType: 'HTML',
            //         content: eventBody || eventSubject
            //     },
            //     start: { dateTime: start.toISOString(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
            //     end: { dateTime: end.toISOString(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }
            // });
            addLog(`Created event: ${res.id}`);
            setEventSubject('');
            setEventBody('');
            await fetchEvents();
        } catch (e: any) {
            addLog(`Error creating event: ${e.message}`);
        }
    };

    const deleteEvent = async (id: string) => {
        try {
            addLog(`Deleting event: ${id}...`);
            if (!docApi.deleteCalendarEvent) throw new Error('API deleteCalendarEvent not implemented');
            await docApi.deleteCalendarEvent(id);
            addLog(`Deleted event: ${id}`);
            await fetchEvents();
        } catch (e: any) {
            addLog(`Error deleting event: ${e.message}`);
        }
    }

    const renderTabButton = (tab: TabType, icon: React.ReactNode, label: string) => (
        <button
            onClick={() => setActiveTab(tab)}
            className={`flex items-center space-x-2 px-4 py-2 rounded-t-lg transition-colors ${activeTab === tab
                ? 'bg-white text-blue-600 border-t-2 border-blue-600 font-medium'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
        >
            {icon}
            <span>{label}</span>
        </button>
    );

    return (
        <div className="flex flex-col h-full bg-gray-50 min-h-[500px] p-4">
            <div className="flex space-x-1 border-b mb-4">
                {renderTabButton('todo', <CheckSquare size={16} />, 'Tasks')}
                {renderTabButton('calendar', <Calendar size={16} />, 'Calendar')}
                {renderTabButton('email', <Mail size={16} />, 'Emails')}
            </div>

            <div className="flex-1 space-y-4">
                {/* TODO TAB */}
                {activeTab === 'todo' && (
                    <Card>
                        <CardTitle>Todo Manager</CardTitle>
                        <CardContent>
                            <div className="flex space-x-2 mb-4">
                                <input
                                    className="flex-1 border rounded px-3 py-2 text-sm"
                                    value={taskTitle}
                                    onChange={e => setTaskTitle(e.target.value)}
                                    placeholder="Enter task title"
                                    onKeyDown={e => e.key === 'Enter' && createTask()}
                                />
                                <Button onClick={createTask} icon={Plus}>
                                    Add
                                </Button>
                                <Button onClick={fetchTasks} variant="ghost" icon={RefreshCw}>
                                    Refresh
                                </Button>
                            </div>

                            <div className="space-y-2 max-h-[400px] overflow-y-auto">
                                {tasks.map((task, i) => (
                                    <div key={task.id || i} className="flex justify-between items-center p-3 bg-white border rounded shadow-sm">
                                        <div>
                                            <div className="font-medium">{task.title}</div>
                                            <div className="text-xs text-gray-500">Status: {task.status}</div>
                                        </div>
                                        <button
                                            onClick={() => deleteTask(task.id)}
                                            className="text-red-500 hover:bg-red-50 p-1 rounded"
                                        >
                                            <Trash size={16} />
                                        </button>
                                    </div>
                                ))}
                                {tasks.length === 0 && <div className="text-center text-gray-400 py-4">No tasks found</div>}
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* CALENDAR TAB */}
                {activeTab === 'calendar' && (
                    <Card>
                        <CardTitle>Calendar Manager</CardTitle>
                        <CardContent>
                            <div className="bg-white p-3 border rounded mb-4 space-y-3">
                                <input
                                    className="w-full border rounded px-3 py-2 text-sm"
                                    value={eventSubject}
                                    onChange={e => setEventSubject(e.target.value)}
                                    placeholder="Event Subject"
                                />
                                <textarea
                                    className="w-full border rounded px-3 py-2 text-sm"
                                    value={eventBody}
                                    onChange={e => setEventBody(e.target.value)}
                                    placeholder="Description (optional)"
                                    rows={2}
                                />
                                <div className="flex justify-end space-x-2">
                                    <Button onClick={fetchEvents} variant="ghost" icon={RefreshCw}>
                                        Refresh
                                    </Button>
                                    <Button onClick={createEvent} icon={Plus}>
                                        Create Event
                                    </Button>
                                </div>
                            </div>

                            <div className="space-y-2 max-h-[400px] overflow-y-auto">
                                {events.map((event, i) => (
                                    <div key={event.id || i} className="flex justify-between items-center p-3 bg-white border rounded shadow-sm">
                                        <div>
                                            <div className="font-medium">{event.subject}</div>
                                            <div className="text-xs text-gray-500">
                                                {new Date(event.start.dateTime).toLocaleString()} - {new Date(event.end.dateTime).toLocaleTimeString()}
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => deleteEvent(event.id)}
                                            className="text-red-500 hover:bg-red-50 p-1 rounded"
                                        >
                                            <Trash size={16} />
                                        </button>
                                    </div>
                                ))}
                                {events.length === 0 && <div className="text-center text-gray-400 py-4">No future events found</div>}
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* EMAIL TAB */}
                {activeTab === 'email' && (
                    <Card>
                        <CardTitle>Recent Emails</CardTitle>
                        <CardContent>
                            <div className="flex justify-end mb-4">
                                <Button onClick={fetchEmails} icon={RefreshCw}>
                                    Refresh Inbox
                                </Button>
                            </div>
                            <div className="space-y-2 max-h-[400px] overflow-y-auto">
                                {emails.map((email, i) => (
                                    <div key={email.id || i} className="p-3 bg-white border rounded shadow-sm space-y-1">
                                        <div className="font-medium truncate">{email.subject}</div>
                                        <div className="flex justify-between text-xs text-gray-500">
                                            <span>{email.from.name}</span>
                                            <span>{new Date(email.receivedDateTime).toLocaleDateString()}</span>
                                        </div>
                                        <div className="text-xs text-gray-400 truncate">{email.bodyPreview}</div>
                                    </div>
                                ))}
                                {emails.length === 0 && <div className="text-center text-gray-400 py-4">No emails fetched</div>}
                            </div>
                        </CardContent>
                    </Card>
                )}
            </div>

            {/* LOGS */}
            <div className="mt-4 border-t pt-2">
                <div className="text-xs font-bold text-gray-500 mb-1">Activity Log</div>
                <div className="bg-black text-green-400 p-2 rounded text-xs font-mono h-32 overflow-y-auto">
                    {logs.map((log, i) => (
                        <div key={i}>{log}</div>
                    ))}
                    {logs.length === 0 && <span className="opacity-50">Waiting for actions...</span>}
                </div>
            </div>
        </div>
    );
}
