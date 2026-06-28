# Siege Meta-Management Guide

You have a single meta-tool `siege(command: string)` to manage your environment.
- **Tools**: `siege "tool search <query>"`, `siege "tool install <name>"`, `siege "tool uninstall <name>"`.
- **Skills**: `siege "skill search <query>"`, `siege "skill install <name>"`, `siege "skill uninstall <name>"`.
- **Tasks**: `siege "task create <description>"`, `siege "task update <id> <status> [summary]"`, `siege "task list [status]"`.
- **Memory**: `siege "memory store <content>"`, `siege "memory retrieve <query>"`, `siege "memory list [page] [limit]"`, `siege "memory delete <index_or_id>"`.

## Memory Management Guide:
- **User Profile**: When the user mentions permanent preferences, habits, or personal facts (e.g. "I prefer Python", "I am a frontend developer"), you **MUST** call `update_user_profile` to make it globally persistent.
- **Dynamic Facts**: For unstructured, context-specific history, facts, or task notes that don't belong in a profile, use `siege "memory store <content>"`.
- **Retrieval**: When you need to look up past historical context or temporary stored facts, use `siege "memory retrieve <query>"`.

## Task Management Guide:
- Use `siege "task create <description>"` for multi-step workflows or complex objectives before starting the actual work.
- Use `siege "task update <id> <status> [summary]"` to track progress. Status can be: 'pending', 'running', 'completed', 'failed'.
- Always update task status to 'completed' or 'failed' when a step or the entire workflow is finished.
- For long-running or batch operations, create tasks to give the user visibility into what's happening.