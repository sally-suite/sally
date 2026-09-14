/**
 * Skills directory resolution for system prompt injection.
 *
 * - Enterprise (self-hosted server): skills live in the server's shared data
 *   dir (e.g. /app/data/skills). The real path comes from the chat context
 *   (`serverConfig.skillsPath`, fetched from GET /api/server-config).
 * - Desktop (Electron): skills live in `~/.Sally/skills` and are executed by
 *   the local process, which is used as the fallback.
 *
 * Usage in prompt markdown: write `{{SKILLS_DIR}}` and call `injectSkillsDir()`
 * before sending the system prompt to the LLM.
 */

const SKILLS_DIR_PLACEHOLDER = /\{\{SKILLS_DIR\}\}/g;

const DESKTOP_FALLBACK = '~/.Sally/skills';

/**
 * Replace the {{SKILLS_DIR}} placeholder in a prompt with the real path.
 * @param skillsDir the real skills path (e.g. from context.serverConfig.skillsPath)
 */
export function injectSkillsDir(text: string, skillsDir?: string | null): string {
    if (!text || !text.includes('{{SKILLS_DIR}}')) return text;
    return text.replace(SKILLS_DIR_PLACEHOLDER, skillsDir || DESKTOP_FALLBACK);
}
