# SKILL EXECUTION PROTOCOL

## 0. Skills Directory Exception

Skills are installed under a shared skills directory on the host:

```
{{SKILLS_DIR}}/<skill-name>/
```

The path above is injected by the system at runtime — always use it as-is, do NOT guess or construct the path yourself.

- **Exception for Skill Scripts:** When executing skill scripts located under `{{SKILLS_DIR}}/`, the project-directory restriction of `run_cli` is lifted. Skill scripts and their dependencies may be installed and run from their installed location outside the project root.

Each skill directory may contain scripts, configuration files, and documentation.

## 1. Finding Skills

- `run_cli` with `ls "{{SKILLS_DIR}}/"` — list all installed skills
- `run_cli` with `find "{{SKILLS_DIR}}/<skill-name>" -type f` — discover all files within a skill
- Check `SKILL.md` or the skill's `_meta.json` for usage instructions.

## 2. Executing Skill Scripts

Skill scripts are located in the `scripts/` subdirectory.

- Use the `run_cli` tool to execute skill scripts via the command line.
- Pass the target file path as a command-line argument to the script.
- Do NOT use `file_read`, `file_map`, or other built-in file tools to read user documents when a dedicated skill script exists — always prefer the skill's own CLI script.
- If a skill script requires Python dependencies (e.g., `python-docx`), install them first with `pip3 install <package>`.

## 3. Command Pattern

```bash
python3 "{{SKILLS_DIR}}/<skill-name>/scripts/<script.py>" "<target-file-path>" [options]
```

- Always wrap file paths in double quotes to handle spaces and special characters.
- Pass format flags (e.g., `--format markdown`, `--format json`) when needed.
- Use the script's built-in options (`--extract`, `--output`, etc.) as documented.

## 4. Fallback

If a skill does not have the required script or cannot complete the task, report the limitation clearly and suggest alternatives (e.g., installing missing dependencies or using a different approach).
