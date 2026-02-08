# Scripts Directory

This directory contains utility scripts for managing the mate-chat project and its submodules.

## Git Submodule Synchronization Script

The `sync-submodules.sh` script provides convenient commands for managing git submodules in this project.

### Available Submodules

The project currently includes the following submodules:

1. **web-chat** - git@github.com:hongyin163/sheet-chat-server.git
2. **web-chat-zh** - git@github.com:hongyin163/sally-web-cn.git
3. **pandoc-server** - git@github.com:hongyin163/pandoc-server.git
4. **sally-cdn** - git@github.com:hongyin163/sally-cdn.git

### Usage

Run the script from the root directory of the project:

```bash
./scripts/sync-submodules.sh [command]
```

### Commands

#### `pull`

Pulls the latest changes from all submodules.

```bash
./scripts/sync-submodules.sh pull
```

This will:

- Iterate through all submodules
- Check for uncommitted changes (skip if found)
- Pull the latest changes from the current branch

#### `push`

Pushes local changes from all submodules.

```bash
./scripts/sync-submodules.sh push
```

This will:

- Iterate through all submodules
- Check for uncommitted changes
- Prompt for a commit message for each submodule with changes
- Commit and push changes to the remote repository

#### `status`

Shows the status of all submodules.

```bash
./scripts/sync-submodules.sh status
```

This will display:

- Current branch
- Remote URL
- Latest commit
- Clean/uncommitted status
- Ahead/behind remote status

#### `update`

Updates all submodules to the latest commit.

```bash
./scripts/sync-submodules.sh update
```

This will:

- Sync submodule URLs with .gitmodules
- Update all submodules to their latest remote commits

#### `sync`

Syncs submodule URLs with .gitmodules configuration.

```bash
./scripts/sync-submodules.sh sync
```

Useful after modifying `.gitmodules` to update the tracked URLs.

#### `init`

Initializes and clones all submodules.

```bash
./scripts/sync-submodules.sh init
```

Useful when cloning the project for the first time or after adding new submodules.

#### `foreach`

Executes a command in each submodule.

```bash
./scripts/sync-submodules.sh foreach 'git status'
```

This allows you to run any git command (or other commands) in each submodule directory.

Examples:

```bash
./scripts/sync-submodules.sh foreach 'git log -1'
./scripts/sync-submodules.sh foreach 'git branch'
./scripts/sync-submodules.sh foreach 'ls -la'
```

#### `help`

Shows the help message with all available commands.

```bash
./scripts/sync-submodules.sh help
```

### Examples

**Pull all submodules:**

```bash
./scripts/sync-submodules.sh pull
```

**Check status of all submodules:**

```bash
./scripts/sync-submodules.sh status
```

**Push changes from all submodules:**

```bash
./scripts/sync-submodules.sh push
```

**Update all submodules to latest:**

```bash
./scripts/sync-submodules.sh update
```

**Run git status in each submodule:**

```bash
./scripts/sync-submodules.sh foreach 'git status'
```

### Notes

- The script automatically detects all submodules configured in `.gitmodules`
- Colored output makes it easy to distinguish between information, warnings, and errors
- The `push` command will prompt for a commit message for each submodule with changes
- The script skips submodules that are not initialized

### Troubleshooting

**Submodule not initialized:**
Run the `init` command to initialize all submodules:

```bash
./scripts/sync-submodules.sh init
```

**Changes not being pulled:**
Ensure there are no uncommitted changes in the submodule. The `pull` command skips submodules with uncommitted changes.

**Submodule URL changed:**
Run the `sync` command to update submodule URLs:

```bash
./scripts/sync-submodules.sh sync
```

### Git Submodule Basics

For reference, here are some basic git submodule commands:

```bash
# List all submodules
git submodule status

# Add a new submodule
git submodule add <repository-url> <path>

# Remove a submodule
git submodule deinit <path>
git rm <path>

# Update a specific submodule
git submodule update --remote <path>

# Sync submodule URLs
git submodule sync
```
