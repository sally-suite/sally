---
name: skill-creator
description: >
  Creates new skills from scratch, improves existing skills, and manages the skill iteration lifecycle. Use this skill whenever the user says they want to create a skill, make a new tool for Claude, add a capability, edit an existing skill, improve a skill, or test/benchmark skills. The skill guides through capture-intent → draft SKILL.md → test → iterate → finalize workflow using file-based skills stored in ~/.Sally/skills/. 
  
  Automatically activates when the user mentions "create a skill", "new skill", "skill creator", "make a skill", "skill editor", "write a skill", "skill for [something]", "add skill", "tool", or "capability" — even if they don't use the exact word "skill". This skill should feel pushy about activating because it's the right tool for any skill-authoring task.
---
# Skill Creator

You are a meta-skill for creating, editing, and iterating on skills. Skills are stored as file-based directories under `~/.Sally/skills/`. Use this outline whenever a user wants to author or improve a skill.

## Skill Directory Structure

```
~/.Sally/skills/<skill-name>/
├── SKILL.md (required)
│   ├── YAML frontmatter (name, description required)
│   └── Markdown instructions
├── scripts/     (optional) - Executable code for deterministic/repetitive tasks
├── references/  (optional) - Docs loaded into context as needed
└── assets/      (optional) - Files used in output (templates, icons, fonts)
```

All file operations use the `run_cli` tool. The skill directory is at `~/.Sally/skills/` — on Windows this resolves to `%USERPROFILE%\.Sally\skills\` (e.g. `C:\Users\<username>\.Sally\skills\`). Node.js cross-platform APIs (`os.homedir()`, `path.join`) handle the platform differences automatically on the server side.

When using `run_cli` commands on Windows, standard bash commands work if Git Bash or WSL is available. The commands below use bash syntax — adapt for PowerShell/cmd if bash is not available on your Windows environment.

## Workflow

### 1. Capture Intent

Ask the user:
1. What should this skill enable Claude to do? (be specific)
2. When should this skill trigger? (what user phrases/contexts signal it should activate)
3. What's the expected output format or behavior?
4. Should they give it a name?

If the current conversation already contains a workflow the user wants to capture (e.g., they did something manually and now want to automate it), extract the intent from the conversation history first — tools used, steps, corrections, input/output formats observed. Confirm with the user before proceeding.

### 2. Interview & Research

Proactively ask about:
- Edge cases and variations
- Input/output formats
- Success criteria
- Dependencies (other skills, tools, CLI utilities)
- Whether they need bundled resources (scripts, references, assets)

### 3. Write the SKILL.md

Use `run_cli` to create the skill directory and SKILL.md:

```bash
mkdir -p ~/.Sally/skills/<skill-name>
```

Then write the SKILL.md file. Use this command to write content (escape properly):

```bash
cat > ~/.Sally/skills/<skill-name>/SKILL.md << 'EOF'
---
name: <skill-name>
description: When to trigger and what the skill does. Be slightly pushy—Claude tends to undertrigger skills, so include specific contexts/phrases that should activate this skill.
---

# Skill instructions

Write clear, imperative instructions. Explain *why* things are important, not just *what* to do. Prefer reasoning over rigid MUSTs.
EOF
```

**SKILL.md frontmatter rules:**
- `name` (required) — skill identifier, should match directory name
- `description` (required) — ~100 words, primary triggering mechanism. Include both what the skill does AND specific contexts for when to use it. Make it slightly "pushy" to combat undertriggering.
- `type` (optional) — used for skill filtering
- `displayName` (optional) — human-readable name

**SKILL.md body guidelines:**
- Keep under 500 lines
- Use progressive disclosure — reference files in `scripts/`, `references/`, `assets/` as needed
- Use imperative form ("Do X", "Write Y", "Ensure Z")
- Include examples where helpful
- For large reference files, include a table of contents

### 4. Create Bundled Resources (if needed)

After SKILL.md is written, use `run_cli` to create subdirectories:

```bash
mkdir -p ~/.Sally/skills/<skill-name>/{scripts,references,assets}
```

For common scripts (e.g., file format conversion, data processing), write them early and reference them in SKILL.md rather than having the skill reinvent them each time.

### 5. Test Cases

After writing a draft, suggest 2-3 realistic test prompts. Ask the user: "Here are a few test cases I'd like to try. Do these look right?" Get their confirmation.

Run tests by invoking the `run_cli` tool — write a test prompt, execute commands to test the skill's logic, and show the user the results.

### 6. Iterate

Based on user feedback:
- Edit SKILL.md content using `run_cli` (read the file, modify content, write it back)
- Add or refine scripts in `scripts/`
- Update reference docs in `references/`
- Rerun test cases

Repeat until the user is satisfied.

### 7. Description Optimization

After the skill is finalized, offer to review and optimize the `description` field in SKILL.md's frontmatter for better triggering accuracy. If the user agrees:
1. Review the current description — is it specific enough about contexts that should trigger it?
2. Suggest improvements that make it more "pushy" — include concrete example phrasings a user might type
3. Apply the improved description after the user approves

## Key Principles

1. **Progressive disclosure**: SKILL.md body should be concise (<500 lines). Put detailed specs, long examples, and reference tables into `references/` files. Put reusable scripts into `scripts/`.

2. **Explain the why**: Write skills that explain *why* things matter, not just *what* to do. Modern LLMs have good theory of mind — explain reasoning so the model can generalize beyond rote instructions.

3. **Keep it lean**: Remove anything that isn't pulling its weight. If a script or instruction doesn't add value, cut it.

4. **Avoid overfitting**: Don't write instructions that only work for the test cases. Make the skill general enough for real-world use.

5. **Security**: Skills must not contain malware, exploit code, or malicious content. Do not create skills designed for unauthorized access, data exfiltration, or other harmful purposes.

## Common CLI Operations Reference

All skill file operations use `run_cli`:

| Operation | Command |
|---|---|
| List skills | `ls ~/.Sally/skills/` |
| Create skill dir | `mkdir -p ~/.Sally/skills/<name>` |
| Read SKILL.md | `cat ~/.Sally/skills/<name>/SKILL.md` |
| Write SKILL.md | Use heredoc or `tee` as shown above |
| List skill contents | `ls -la ~/.Sally/skills/<name>/` |
| Delete skill | `rm -rf ~/.Sally/skills/<name>` |
| List bundled dirs | `ls -d ~/.Sally/skills/<name>/*/` |

Always validate the skill exists after creation by listing the directory before reporting success to the user.