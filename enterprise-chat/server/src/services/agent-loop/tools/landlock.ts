/**
 * Landlock filesystem confinement for the shell tool's full-access preset
 * (see enterprise-chat/docs/permission-mode-enterprise-design.md §3.2).
 *
 * `landlock-exec` (a small C helper compiled into dist/ at image build time)
 * applies a kernel-level Landlock ruleset limiting a command and all its
 * children to: read/execute under system paths, full access under the project
 * root (+ /tmp, /dev and the shared SKILLS_DIR). Tool caches are redirected to
 * a per-project /tmp dir
 * because the shared server home must stay out of reach. This makes
 * 'full-access' mean "approval-free inside the project directory" — commands
 * physically cannot touch other users' workspaces or server secrets.
 *
 * Availability is feature-detected once with a real syscall probe (--probe):
 * Linux + helper binary present + kernel actually supporting Landlock (a
 * version string is not enough — e.g. Docker Desktop's linuxkit kernel reports
 * 6.x but returns ENOSYS). When unavailable, resolvePermissionMode() downgrades
 * full-access to workspace-write (the approval-card preset).
 * @module services/agent-loop/tools/landlock
 */

import fsSync from 'fs';
import os from 'os';
import path from 'path';
import { createHash } from 'node:crypto';
import { spawn } from 'child_process';
import { SKILLS_DIR } from '../../../constants/paths';

/** Compiled C helper. The server ships as a flat esbuild bundle (dist/bundle.js),
 * so the helper sits next to it in dist/ — not four levels up from a tsc tree. */
const HELPER_PATH = path.resolve(__dirname, 'landlock-exec');

/** Read-only system paths commands need to run (executables, libs, config).
 * /proc is deliberately excluded: same-uid /proc/<pid>/environ would leak the
 * server process secrets even inside the sandbox. */
const RO_PATHS = ['/usr', '/bin', '/sbin', '/lib', '/lib64', '/etc', '/opt'];

/** Writable paths outside the project every toolchain needs:
 * - /tmp, /dev: temp files and device nodes.
 * - SKILLS_DIR: the agent may install (siege) and create/modify skills
 *   during runs — skills are a shared store, not per-project data. */
const RW_PATHS = ['/tmp', '/dev', SKILLS_DIR];

let cachedAvailable: boolean | null = null;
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
 * authoritative check; kernel version strings are not (see doc §3.2).
 */
export function probeLandlock(): Promise<boolean> {
  if (!probePromise) {
    if (!staticChecksPass()) {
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
      if (!ok) {
        console.warn('[landlock] probe failed (kernel lacks Landlock or helper broken); ' +
          'full-access will be downgraded to workspace-write');
      }
    });
  }
  return probePromise;
}

let probedOk: boolean | null = null;

/**
 * Cheap synchronous availability state: static checks + last probe outcome.
 * full-access decisions MUST use the async probeLandlock(); this sync view
 * exists only for the shell.ts exec-wrap check (where a positive static check
 * plus a resolved probe both gate the mode already).
 */
export function isLandlockAvailable(): boolean {
  if (cachedAvailable === null) {
    cachedAvailable = staticChecksPass();
    if (!cachedAvailable) {
      console.warn('[landlock] static checks failed (need Linux, kernel >= 5.13, dist/landlock-exec, SHELL_LANDLOCK != off)');
    }
  }
  return cachedAvailable && probedOk === true;
}

// Kick off the authoritative probe at module load; the async
// resolvePermissionMode() below awaits it before honoring full-access.
probeLandlock().then((ok) => { probedOk = ok; });

/** Quote a path/command for safe single-shell-word embedding (POSIX). */
function shellQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

/** Per-project tool-cache dir under /tmp; the shared server home is not writable. */
function cacheDirFor(projectRoot: string | null): string {
  const key = createHash('sha1').update(projectRoot ?? 'workspace').digest('hex').slice(0, 12);
  return path.join('/tmp', `sally-cache-${key}`);
}

/**
 * Wrap a login-shell command string so it runs under landlock-exec confined
 * to the given project root (plus /tmp, /dev and SKILLS_DIR). Only call when
 * isLandlockAvailable() is true. Each argv element is quoted exactly once:
 * the outer shell strips one layer, landlock-exec strcmp's the --ro/--rw
 * tokens verbatim, and the inner shell parses the -c script itself.
 */
export function wrapCommandWithLandlock(loginCommand: string, projectRoot: string | null): string {
  const rw = [...(projectRoot ? [projectRoot] : []), ...RW_PATHS];
  const cache = cacheDirFor(projectRoot);
  const cacheEnv =
    `export npm_config_cache=${shellQuote(path.join(cache, 'npm'))} ` +
    `XDG_CACHE_HOME=${shellQuote(cache)} ` +
    `PIP_CACHE_DIR=${shellQuote(path.join(cache, 'pip'))};`;
  const args = [
    HELPER_PATH,
    ...RO_PATHS.flatMap((p) => ['--ro', p]),
    ...rw.flatMap((p) => ['--rw', p]),
    '--',
    getDefaultShellForLandlock(),
    '-c',
    `${cacheEnv} ${loginCommand}`,
  ];
  return args.map(shellQuote).join(' ');
}

function getDefaultShellForLandlock(): string {
  return process.env.SHELL || '/bin/bash';
}
