// ⚠️ DEPRECATED: This file has been split into:
//   - db.ts        (shared SessionDB class + interfaces)
//   - session.ts   (session CRUD)
//   - skill.ts     (user skill CRUD)
//   - memory.ts    (user memory CRUD)
//
// Please update imports. This re-export shim will be removed in the future.

export { initDB } from './db';
export type { Session, UserSkill, UserMemory } from './db';
export { sessionDB } from './db';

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