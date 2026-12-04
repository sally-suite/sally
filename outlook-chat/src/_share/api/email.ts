import { IEmailService, TodoTask, TodoTaskResult } from 'chat-list/types/api/email'

import {
  insertText,
  insertTable,
  getSelectedText,
  registSelectEvent,
  runScript, insertImage,
  getDocumentContent,
  getSelectedImageInfo,
  setSubject,
  setBody,
  setToRecipients,
  setCCRecipients,
  setBCCRecipients,
  openDialog,
  deselect,
  getAttachments,
  getRecentEmailHistory,
  getEmailFullContent,
  searchEmail,
  sendEmail
} from '../add-on/outlook'

import {
  createTodoTask,
  getTodoTasks,
  deleteTodoTask,
  updateTodoTask
} from '../add-on/outlook-task'

import {
  createCalendarEvent,
  updateCalendarEvent,
  deleteCalendarEvent,
  getCalendarEvents
} from '../add-on/outlook-calendar'

import {
  moveEmail,
  createMailFolder,
  getMailFolders
} from '../add-on/outlook-folder'

import {
  searchContacts,
  getContacts
} from '../add-on/outlook-contact'



class EmailService implements IEmailService {
  insertTable = insertTable;
  insertImage = insertImage;
  insertText = insertText;
  getSelectedText = getSelectedText;
  getDocumentContent = getDocumentContent;
  getSelectedImageInfo = getSelectedImageInfo;
  registSelectEvent = registSelectEvent;
  runScript = runScript;
  setSubject = setSubject;
  setBody = setBody;
  setToRecipients = setToRecipients;
  setCCRecipients = setCCRecipients;
  setBCCRecipients = setBCCRecipients;
  openDialog = openDialog;
  deselect = deselect;
  getAttachments = getAttachments;
  getRecentEmailHistory = getRecentEmailHistory;
  getEmailFullContent = getEmailFullContent;
  searchEmail = searchEmail;

  createTodoTask = createTodoTask;
  getTodoTasks = getTodoTasks;
  deleteTodoTask = deleteTodoTask;
  updateTodoTask = updateTodoTask;

  createCalendarEvent = createCalendarEvent;
  updateCalendarEvent = updateCalendarEvent;
  deleteCalendarEvent = deleteCalendarEvent;
  getCalendarEvents = getCalendarEvents;

  moveEmail = moveEmail;
  createMailFolder = createMailFolder;
  getMailFolders = getMailFolders;

  searchContacts = searchContacts;
  getContacts = getContacts;

  sendEmail = sendEmail;
}

export default new EmailService();