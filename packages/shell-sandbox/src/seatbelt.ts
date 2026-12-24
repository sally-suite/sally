/**
 * Seatbelt filesystem-confinement backend (macOS only), following the Harness
 * dsh-sandbox-local macOS runner: allow-default + `(deny file-write*)` + a
 * write whitelist derived from the caller-supplied writable roots (rule order
 * matters — the last matching rule wins, so the per-root allows override the
 * blanket deny).
 *
 * `sandbox-exec` is Apple-deprecated but still ships on current macOS; the
 * backend is therefore feature-detected with a real probe run and degrades
 * honestly (confineCommand() → null, approval card remains the boundary) the
 * day Apple removes it. No helper binary is needed — sandbox-exec is part of
 * the OS. Set SHELL_SEATBELT=off to disable.
 * @module shell-sandbox/seatbelt
 */

import fsSync from 'fs';
import { spawn } from 'child_process';
import { shellQuote } from './shell-quote';

const SANDBOX_EXEC = '/usr/bin/sandbox-exec';

/** Shell sink every command needs: rc-sourcing emits `2>/dev/null` and
 * pipelines discard output there. Like the Harness read-only profile, the
 * /dev/null sink is always granted regardless of the caller's writable set. */
const ALWAYS_WRITABLE = ['/dev/null'];

let cachedStatic: boolean | null = null;
let probePromise: Promise<boolean> | null = null;

/** Static (synchronous) pre-check: platform + env + binary present. */
function staticChecksPass(): boolean {
  return (
    process.platform === 'darwin' &&
    process.env.SHELL_SEATBELT !== 'off' &&
    (() => {
      try {
        return fsSync.statSync(SANDBOX_EXEC).isFile();
      } catch {
        return false;
      }
    })()
  );
}

/**
 * Real availability check: run sandbox-exec with a trivial allow-all profile
 * and require exit 0. Memoized — one probe per server process. Catches
 * machine-specific breakage (binary removed, profile engine rejects
 * third-party use) that a stat check cannot see.
 */
export function probeSeatbelt(): Promise<boolean> {
  if (!probePromise) {
    if (!staticChecksPass()) {
      probePromise = Promise.resolve(false);
    } else {
      probePromise = new Promise<boolean>((resolve) => {
        try {
          const child = spawn(SANDBOX_EXEC, ['-p', '(version 1)(allow default)', '/usr/bin/true'], {
            stdio: 'ignore',
          });
          child.on('exit', (code) => resolve(code === 0));
          child.on('error', () => resolve(false));
        } catch {
          resolve(false);
        }
      });
    }
    probePromise.then((ok) => {
      if (!ok) {
        console.warn('[shell-sandbox] seatbelt probe failed (sandbox-exec missing or broken); ' +
          'commands will run without kernel confinement');
      }
    });
  }
  return probePromise;
}

let probedOk: boolean | null = null;

/**
 * Cheap synchronous availability state: static checks + last probe outcome.
 * Synchronous consumers MUST await ensureSandboxProbed() first so the probe
 * has settled before consulting this.
 */
export function isSeatbeltAvailable(): boolean {
  if (cachedStatic === null) {
    cachedStatic = staticChecksPass();
    if (!cachedStatic) {
      console.warn('[shell-sandbox] seatbelt static checks failed (need darwin, /usr/bin/sandbox-exec, SHELL_SEATBELT != off)');
    }
  }
  return cachedStatic && probedOk === true;
}

/** Awaitable probe state (closes the module-load race for async consumers). */
export function ensureSeatbeltProbed(): Promise<boolean> {
  return probeSeatbelt();
}

// Kick off the authoritative probe at module load so the common case (first
// shell command arrives seconds later) finds the result already settled.
probeSeatbelt().then((ok) => { probedOk = ok; });

/** Seatbelt matches RESOLVED paths (/tmp IS /private/tmp) — canonicalize each
 * root so the whitelist actually applies. Roots that don't exist are skipped
 * (Seatbelt cannot grant them; granting a missing path would silently no-op). */
function canonicalRoot(p: string): string | null {
  try {
    return fsSync.realpathSync(p);
  } catch {
    return null;
  }
}

/** Quote a path for embedding in an SBPL (sandbox profile language) string. */
function sbplQuote(s: string): string {
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/**
 * Wrap a login-shell command string so it runs under sandbox-exec with:
 * reads allowed everywhere, writes denied globally, writes allowed to the
 * canonicalized caller roots (+ /dev/null). Only call when
 * isSeatbeltAvailable() is true.
 */
export function wrapWithSeatbelt(
  loginCommand: string,
  writablePaths: (string | null | undefined)[],
): string {
  const roots = new Set(
    [...writablePaths, ...ALWAYS_WRITABLE]
      .filter((p): p is string => typeof p === 'string' && p.length > 0)
      .map(canonicalRoot)
      .filter((p): p is string => p !== null),
  );
  const allowRules = [...roots]
    .map((p) => `(allow file-write* (subpath ${sbplQuote(p)}))`)
    .join('');
  const profile = `(version 1)(allow default)(deny file-write*)${allowRules}`;
  const shell = process.env.SHELL || '/bin/zsh';
  return `${shellQuote(SANDBOX_EXEC)} -p ${shellQuote(profile)} ${shellQuote(shell)} -c ${shellQuote(loginCommand)}`;
}
