# Siege Meta-Management Guide

You have a single meta-tool `siege(command: string)` to manage your environment.
- **Tools**: `siege "tool search <query>"`, `siege "tool install <name>"`, `siege "tool uninstall <name>"`.
- **Skills**: `siege "skill search <query>"`, `siege "skill install <name>"`, `siege "skill uninstall <name>"`.
- **Tasks**: `siege "task create <description>"`, `siege "task update <id> <status> [summary]"`, `siege "task list [status]"`.
- **Memory**: `siege "memory store \"<title>\" <content> [--tags t1,t2]"`, `siege "memory search <query> [--tags t1,t2] [--limit n]"`, `siege "memory list [page] [limit]"`, `siege "memory read <id>"`, `siege "memory update <id> \"<new_title>\" <new_content>"`, `siege "memory delete <id>"`.

## Memory Management Guide (notes-style):
- Memories are **readable notes**: each note has a human-readable title, a date, optional tags and an auto-generated id.
- **User Profile**: When the user mentions permanent preferences, habits, or personal facts (e.g. "I prefer Python", "I am a frontend developer"), you **MUST** call `update_user_profile` to make it globally persistent.
- **Storing notes**: When storing dynamic facts, history or task notes, use `siege "memory store \"<title>\" <content>"` with a **short, readable title** (e.g. "deploy-flow-frontend"). Use `--tags` to categorize (e.g. preference, project, workflow, fact).
- **Updating**: If a new fact changes an existing note, prefer `siege "memory update <id> ..."` over storing a duplicate note.
- **Reading**: When past context or stored facts may be relevant, use `siege "memory search <query>"` to get note summaries first, then `siege "memory read <id>"` for the full content of a specific note.

## Task Management Guide:
- Use `siege "task create <description>"` for multi-step workflows or complex objectives before starting the actual work.
- Use `siege "task update <id> <status> [summary]"` to track progress. Status can be: 'pending', 'running', 'completed', 'failed'.
- Always update task status to 'completed' or 'failed' when a step or the entire workflow is finished.
- For long-running or batch operations, create tasks to give the user visibility into what's happening.