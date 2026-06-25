// ⚠️ DEPRECATED: This file has been split into:
//   - db.ts        (shared interfaces)
//   - session.desk.ts   (session CRUD via API)
//   - skill.desk.ts     (user skill CRUD via API)
//   - memory.desk.ts    (user memory CRUD via API)
//
// Please update imports. This re-export shim will be removed in the future.

export { initDB } from './session';
export type { Session, UserSkill, UserMemory } from './db';

export {
    saveSession,
    getSession,
    getAllSessions,
    deleteSession,
    clearAllSessions,
    getSessionsPaginated,
    searchSessions,
} from './session';

export {
    saveUserSkill,
    getUserSkill,
    getAllUserSkills,
    deleteUserSkill,
} from './skill';

export {
    saveUserMemory,
    getUserMemory,
    getAllUserMemories,
    deleteUserMemory,
} from './memory';
