Write the `command` to run in the tool's shell. The actual shell is chosen automatically:

- **Windows** → default shell is **PowerShell** — Windows PowerShell 5.1 (`powershell.exe`) is preferred first; `pwsh` (PowerShell 7+) is used only if 5.1 is unavailable. `cmd.exe` is used **only** as a last-resort fallback when no PowerShell is available.
- **macOS / Linux** → default shell is **bash / zsh**.

Always write syntax for the active shell. Do **not** assume cmd on Windows just because the OS is Windows.

---

## Windows → write PowerShell syntax (NOT cmd)

Because Windows commands run in PowerShell by default, use PowerShell-native commands and syntax.

| Task | ✅ PowerShell (correct) | ❌ cmd (avoid) |
|------|--------------------------|----------------|
| List files | `Get-ChildItem -Force` | `dir /b` |
| List recursively | `Get-ChildItem -Recurse -Force` | `dir /s /b` |
| Change directory | `Set-Location path` (or prefer the `cwd` parameter) | `cd /d path` |
| Read a file | `Get-Content file.txt` | `type file.txt` |
| View first lines | `Get-Content file.txt -TotalCount 20` | `more file.txt` |
| Copy | `Copy-Item src dst` | `copy src dst` |
| Move/Rename | `Move-Item / Rename-Item` | `move` / `ren` |
| Delete file/folder | `Remove-Item path -Recurse -Force` | `del` / `rd /s /q` |
| Make directory | `New-Item -ItemType Directory -Force path` | `mkdir path` |
| Grep / search text | `Select-String -Path file.txt -Pattern "foo"` | `findstr "foo" file.txt` |
| Find files by name | `Get-ChildItem -Recurse -Filter "*.ts"` | `dir /s /b *.ts` |
| Environment variable | `$env:MY_VAR = "value"` / `$env:MY_VAR` | `set MY_VAR=value` / `%MY_VAR%` |
| Print a value | `Write-Output "hello"` | `echo hello` |
| Current path | `Get-Location` | `cd` |

### PowerShell-specific best practices

- **`@` (splatting / here-strings)** — use it for cleaner, longer commands:
  - Parameter splatting: pass a hashtable of parameters with `@`.
    ```powershell
    $params = @{ Path = "C:\repo"; Recurse = $true; Filter = "*.ts" }
    Get-ChildItem @params
    ```
  - Multi-line / long strings: use here-strings with `@"..."@` (expands `$var`) or `@'...'@` (literal, no expansion).
    ```powershell
    $script = @'
    line one
    line two with literal $dollar
    '@
    ```
- **Avoid cmd-only `&&` / `||`**: they only work in PowerShell 7+, not Windows PowerShell 5.1. Use `;` (always run next) or run separate commands instead.
- **Quoting**: wrap paths/values containing spaces in quotes. In PowerShell use single quotes for literals and double quotes for expansion.
- **`$` is special**: prefix with a backtick `` `$ `` or use single quotes to keep a literal `$`.
- **Case-insensitive**: PowerShell is case-insensitive, but keep cmdlets in PascalCase for clarity.
- **Keep commands short**: very long single-line commands can hit shell limits. For long logic, prefer a here-string or multiple tool calls rather than one huge line.

---

## macOS / Linux → bash / zsh

Standard POSIX shell syntax is expected.

- List files: `ls -la`
- Read file: `cat file.txt` / `head -n 20 file.txt`
- Grep: `grep -rn "foo" .`
- Change dir: `cd path` (or prefer the `cwd` parameter)
- Env var: `export MY_VAR=value` / read `$MY_VAR`
- Chaining: `&&`, `||`, `;`, pipes `|` all work.
- **Quote paths with spaces**: `cd "My Folder"`.
- **`$` expansion**: use single quotes to keep `$` literal; double quotes expand.
- Escape special chars (`(`, `)`, `&`, `*`, `?`, spaces) or quote them.

---

## Cross-platform rules (avoid errors)

1. **Prefer the `cwd` parameter over `cd`** — it is more reliable and avoids cd-persistence issues across commands.
2. **Never mix shell dialects** — pick the syntax of the active shell for the whole command.
3. **Quote everything that contains spaces or shell-special characters.**
4. **Prefer forward slashes** in paths where possible (`node ./src/index.js`); on Windows PowerShell both `/` and `\` usually work in tool paths.
5. **Don't use `sudo`** and avoid dangerous patterns (`rm -rf`, destructive formatting) — they are blocked/require approval.
6. **Read-only first**: prefer read-only commands (`Get-ChildItem`, `git status`, `npm list`) unless the user explicitly asks to modify.
7. **Node / package CLIs** (node, npm, yarn, pnpm, npx, git, python) run identically in bash, zsh, PowerShell, and cmd — no special handling needed.
8. If a command fails, fix the syntax for the actual default shell and retry (e.g. on Windows, `dir /b` → `Get-ChildItem`).

