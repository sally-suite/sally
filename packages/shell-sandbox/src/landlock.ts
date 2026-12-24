/**
 * Landlock filesystem-confinement backend (Linux only).
 *
 * `landlock-exec` (a small C helper compiled into the host server's dist/ at
 * build time) applies a kernel-level Landlock ruleset limiting a command and
 * all its children to: read/execute under system paths, full access under the
 * caller-supplied writable roots. The helper binary sits next to the server's
 * bundled entrypoint (dist/landlock-exec); its location can be overridden with
 * SHELL_LANDLOCK_HELPER.
 *
 * Availability is feature-detected once with a real syscall probe (--probe):
 * Linux + helper binary present + kernel actually supporting Landlock (a
 * version string is not enough — e.g. Docker Desktop's linuxkit kernel reports
 * 6.x but returns ENOSYS). When unavailable, confineCommand() returns null and
 * the caller degrades honestly (approval card remains the boundary).
 * @module shell-sandbox/landlock
 */

import fsSync from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { shellQuote } from './shell-quote';

/** Compiled C helper. The host server ships as a flat esbuild bundle
 * (dist/bundle.js), so the helper sits next to it in dist/ — not four levels
 * up from a tsc tree. */
const HELPER_PATH =
  process.env.SHELL_LANDLOCK_HELPER || path.resolve(__dirname, 'landlock-exec');

/** Read-only system paths commands need to run (executables, libs, config).
 * /proc is deliberately excluded: same-uid /proc/<pid>/environ would leak the
 * server process secrets even inside the sandbox. */
const RO_PATHS = ['/usr', '/bin', '/sbin', '/lib', '/lib64', '/etc', '/opt'];

let cachedStatic: boolean | null = null;
let probePromise: Promise<boolean> | null = null;

/** Kernel release "5.15.0-xxx" / "6.1.x" — quick static check (>= 5.13).
 * NOT sufficient on its own: some kernels report a new version but lack
 * Landlock (e.g. Docker Desktop's linuxkit 6.x returns ENOSYS), so this is
 * only a cheap pre-filter before the real --probe. */
function kernelSupportsLandlock(): boolean {
  const release = os.release().split('.').map((n) => parseInt(n, 10));
  const major = release[0] ?? 0;
  const minor = release[1] ?? 0;
  return major > 5 || (major === 5 && minor >= 13);
}

/** Static (synchronous) pre-check: platform + env + kernel version + binary present. */
function staticChecksPass(): boolean {
  return (
    process.platform === 'linux' &&
    process.env.SHELL_LANDLOCK !== 'off' &&
    kernelSupportsLandlock() &&
    (() => {
      try {
        return fsSync.statSync(HELPER_PATH).isFile();
      } catch {
        return false;
      }
    })()
  );
}

/**
 * Real availability check: run `landlock-exec --probe`, which actually calls
 * landlock_create_ruleset(2) and exits 0 when the kernel supports Landlock
 * (126 = ENOSYS etc.). Memoized — one probe per server process. This is the
 * authoritative check; kernel version strings are not.
 */
export function probeLandlock(): Promise<boolean> {
  if (!probePromise) {
    const staticOk = staticChecksPass();
    if (!staticOk) {
      probePromise = Promise.resolve(false);
    } else {
      probePromise = new Promise<boolean>((resolve) => {
        try {
          const child = spawn(HELPER_PATH, ['--probe'], { stdio: 'ignore' });
          child.on('exit', (code) => resolve(code === 0));
          child.on('error', () => resolve(false));
        } catch {
          resolve(false);
        }
      });
    }
    probePromise.then((ok) => {
      // Static checks already failed → expected off-platform (macOS/Windows
      // servers); stay silent so the warn only fires on real Linux breakage.
      if (staticOk && !ok) {
        console.warn('[shell-sandbox] landlock probe failed (kernel lacks Landlock or helper broken); ' +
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
 * has settled before consulting this (otherwise an in-flight probe reads as
 * unavailable and the command runs unconstrained).
 */
export function isLandlockAvailable(): boolean {
  if (cachedStatic === null) {
    cachedStatic = staticChecksPass();
    if (!cachedStatic) {
      console.warn('[shell-sandbox] landlock static checks failed (need Linux, kernel >= 5.13, dist/landlock-exec, SHELL_LANDLOCK != off)');
    }
  }
  return cachedStatic && probedOk === true;
}

/** Awaitable probe state (closes the module-load race for async consumers). */
export function ensureLandlockProbed(): Promise<boolean> {
  return probeLandlock();
}

// Kick off the authoritative probe at module load so the common case (first
// shell command arrives seconds later) finds the result already settled.
probeLandlock().then((ok) => { probedOk = ok; });

/**
 * Wrap a login-shell command string so it runs under landlock-exec confined
 * to read-only system paths + the caller-supplied writable roots. Only call
 * when isLandlockAvailable() is true. Each argv element is quoted exactly
 * once: the outer shell strips one layer, landlock-exec strcmp's the --ro/--rw
 * tokens verbatim, and the inner shell parses the -c script itself.
 */
export function wrapWithLandlock(
  loginCommand: string,
  writablePaths: (string | null | undefined)[],
): string {
  const rw = writablePaths.filter((p): p is string => typeof p === 'string' && p.length > 0);
  const args = [
    HELPER_PATH,
    ...RO_PATHS.flatMap((p) => ['--ro', p]),
    ...rw.flatMap((p) => ['--rw', p]),
    '--',
    process.env.SHELL || '/bin/bash',
    '-c',
    loginCommand,
  ];
  return args.map(shellQuote).join(' ');
}
