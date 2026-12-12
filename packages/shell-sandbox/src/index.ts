/**
 * Shell-process sandbox seam (Harness dsh-sandbox style, de-Cordis-ized):
 * confine a login-shell command to a file-effect boundary, or honestly report
 * that no backend exists on this platform.
 *
 * - Linux → Landlock (landlock-exec helper; probe-verified)
 * - macOS → Seatbelt (sandbox-exec; probe-verified)
 * - Windows → no backend yet; confineCommand() returns null
 *
 * `null` is the normalized "no confinement" outcome: callers must treat it as
 * an honest fact (approval card / permission preset remains the only boundary)
 * and never pretend confinement happened. Set SHELL_LANDLOCK=off or
 * SHELL_SEATBELT=off to disable a backend.
 * @module shell-sandbox
 */

import path from 'path';
import {
  ensureLandlockProbed,
  isLandlockAvailable,
  wrapWithLandlock,
} from './landlock';
import {
  ensureSeatbeltProbed,
  isSeatbeltAvailable,
  wrapWithSeatbelt,
} from './seatbelt';

export { probeLandlock, isLandlockAvailable, wrapWithLandlock } from './landlock';
export { probeSeatbelt, isSeatbeltAvailable, wrapWithSeatbelt } from './seatbelt';
import { resolveWin32AclLaunch } from './win32-acl';
export {
  resolveWin32AclLaunch,
  assembleRunnerArgs,
  buildWin32AclSpawn,
  type Win32AclSpawn,
} from './win32-acl';

/** Backend chosen for one confinement. */
export type SandboxBackend = 'landlock' | 'seatbelt';

export interface ConfineOptions {
  /** Absolute directories the confined command may write. Null/undefined and
   * empty-string entries are ignored. Landlock additionally keeps system paths
   * (/usr, /bin, ...) read-only; Seatbelt denies all other writes. */
  writablePaths: (string | null | undefined)[];
  /** Optional per-invocation tool-cache dir: exported inside the wrapped
   * command as npm_config_cache / XDG_CACHE_HOME / PIP_CACHE_DIR. For
   * deployments where the server home must stay out of the sandbox's reach
   * (multi-tenant enterprise); omit when the caller's home is writable. */
  cacheDir?: string;
}

export interface ConfinedCommand {
  command: string;
  backend: SandboxBackend;
}

/**
 * Wrap a login-shell command with the platform sandbox. Returns null when no
 * backend is available on this platform — the caller then runs the command
 * unconstrained and must say so (enforcement 是上报的事实，绝不过度承诺).
 */
export function confineCommand(
  loginCommand: string,
  options: ConfineOptions,
): ConfinedCommand | null {
  let cmd = loginCommand;
  if (options.cacheDir) {
    const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
    const cache = options.cacheDir;
    cmd =
      `export npm_config_cache=${q(path.join(cache, 'npm'))} ` +
      `XDG_CACHE_HOME=${q(cache)} ` +
      `PIP_CACHE_DIR=${q(path.join(cache, 'pip'))};` +
      ` ${cmd}`;
  }
  if (process.platform === 'linux' && isLandlockAvailable()) {
    return { command: wrapWithLandlock(cmd, options.writablePaths), backend: 'landlock' };
  }
  if (process.platform === 'darwin' && isSeatbeltAvailable()) {
    return { command: wrapWithSeatbelt(cmd, options.writablePaths), backend: 'seatbelt' };
  }
  return null;
}

/**
 * Synchronous "any backend available on this platform" view for sync gates
 * (e.g. honoring the model's trust declaration only under real confinement).
 * Synchronous consumers MUST await ensureSandboxProbed() first (the Windows
 * runner resolution is synchronous and needs no probe).
 */
export function isSandboxAvailable(): boolean {
  if (process.platform === 'linux') return isLandlockAvailable();
  if (process.platform === 'darwin') return isSeatbeltAvailable();
  if (process.platform === 'win32') return resolveWin32AclLaunch() !== null;
  return false;
}

/**
 * Await the platform probe so isLandlockAvailable()/isSeatbeltAvailable() (and
 * thus confineCommand()) reflect a settled result. Async tool executors call
 * this once per command; it resolves instantly after the first probe.
 */
export async function ensureSandboxProbed(): Promise<void> {
  if (process.platform === 'linux') await ensureLandlockProbed();
  else if (process.platform === 'darwin') await ensureSeatbeltProbed();
}
