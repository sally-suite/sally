import { LOCAL_USER } from '../plugins/auth';

/**
 * Desk server local SQLite is single-tenant (one machine / one install).
 * Connection identity (enterprise / Sally) must not partition local rows —
 * list/update/delete by id (and projectId where relevant) only.
 *
 * Optional legacy column writes use a stable placeholder email.
 */
export function localDeskRecordEmail(): string {
  return LOCAL_USER.email;
}