/**
 * Multi-workspace Windows ACL confinement runner — Sally's thin ESM wrapper
 * over the official DeepSeek Harness library
 * (`@deepseek-ai/dsh-sandbox-windows-acl`, MIT). The upstream runner script
 * accepts a single `--workspace`; the library underneath (`AclSandbox`)
 * natively supports a `writableDirs` array with one capability-SID write
 * allowlist granted on every directory. This wrapper exposes exactly that:
 * repeated `--workspace` flags, one WRITE_RESTRICTED token, standing ACEs on
 * each root (per-root exact-ACE skip makes re-provision O(1)), one private
 * temp child per invocation, child env TMP/TEMP rewritten to it. Package-
 * manager caches (npm/pip/uv) persist across commands via a standing grant
 * on the `%TEMP%\sally-acl` cache root; only the random private temp child
 * is deleted on exit.
 *
 * Spawned as a separate Node subprocess (never imported into the host CJS
 * bundle); the ACL library entry is resolved by the HOST and passed as argv,
 * so this file carries no dependency-resolution assumptions. In its spawned
 * form the host sets ELECTRON_RUN_AS_NODE=1 (the desk server is
 * Electron-as-Node).
 *
 * Stable argv contract:
 *   [node, win32-acl-runner.mjs, <dsh-acl-lib-entry.js>,
 *    (--workspace <dir>)+, --temp <root>, '--', <argv...>]
 *
 * Failure contract mirrors the upstream runner: every runner-side failure
 * (bad args, missing directories, temp/workspace overlap, token/grant/spawn
 * errors) prints `windows-acl-run: <detail>` to stderr and exits 127 — the
 * host classifies that as sandbox breakage and fails closed. The child is
 * NEVER spawned unrestricted.
 * @module shell-sandbox/win32-acl-runner
 */

import { existsSync, mkdtempSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const RUNNER_SIGNATURE = 'windows-acl-run';
const RUNNER_FAILURE_EXIT = 127;

class RunnerFailure extends Error {}

/** Print the runner-failure signature line and unwind. */
function fail(detail) {
  process.stderr.write(`${RUNNER_SIGNATURE}: ${detail}\n`);
  throw new RunnerFailure(detail);
}

function parseArgs(raw) {
  const workspaces = [];
  let temp;
  let index = 0;
  for (; index < raw.length; index++) {
    const token = raw[index];
    if (token === '--') {
      index++;
      break;
    }
    index++;
    const value = raw[index];
    if (value === undefined) fail(`missing value after ${token}`);
    switch (token) {
      case '--workspace':
        workspaces.push(value);
        break;
      case '--temp':
        temp = value;
        break;
      default:
        fail(`unknown argument: ${token}`);
    }
  }
  if (workspaces.length === 0) fail('missing --workspace');
  if (temp === undefined) fail('missing --temp');
  const argv = raw.slice(index);
  const command = argv[0];
  if (command === undefined) fail('missing command after --');
  return { workspaces, temp, command, args: argv.slice(1) };
}

function requireDirectory(label, dir) {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    fail(`${label} is not an existing directory: ${dir}`);
  }
}

/**
 * Seed one explicit owner ACE on a writable root (non-elevated quirk, found
 * on real Windows hardware): SetNamedSecurityInfoW applying the combined
 * DACL|LABEL grant is denied (Win32 5) on a directory whose DACL carries only
 * inherited ACEs — the mandatory-label write needs the caller's access
 * granted EXPLICITLY, owner-implicit WRITE_DAC is not enough. One benign
 * `icacls <dir> /grant "*S-1-3-0:(F)"` (Creator Owner, this directory only,
 * no inheritance — semantically redundant, the owner already holds implicit
 * full control) unlocks both the label and every later grant on that root.
 * The ACE is STANDING: removing it re-locks the root. Idempotent on re-run.
 */
function seedOwnerAce(dir) {
  try {
    execFileSync('icacls.exe', [dir, '/grant', '*S-1-3-0:(F)'], { stdio: 'ignore' });
  } catch (error) {
    fail(`icacls seed failed for ${dir}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function main() {
  const raw = process.argv.slice(2);
  const aclEntry = raw[0];
  if (!aclEntry) fail('missing ACL library entry path');
  const parsed = parseArgs(raw.slice(1));
  for (const workspace of parsed.workspaces) requireDirectory('--workspace', workspace);
  requireDirectory('--temp', parsed.temp);
  // The persistent cache root (`%TEMP%\sally-acl`) hits the same pristine-
  // directory quirk as the workspaces (label write denied on inherited-only
  // DACLs), so seed it before the standing grant below.
  for (const workspace of parsed.workspaces) seedOwnerAce(workspace);
  seedOwnerAce(parsed.temp);
  mkdirSync(join(parsed.temp, 'npm'), { recursive: true });
  mkdirSync(join(parsed.temp, 'pip'), { recursive: true });
  mkdirSync(join(parsed.temp, 'uv'), { recursive: true });

  let acl;
  try {
    acl = await import(pathToFileURL(aclEntry));
  } catch (error) {
    fail(`cannot load ACL library ${aclEntry}: ${error instanceof Error ? error.message : String(error)}`);
  }
  const { AclSandbox, AclWriteGrant, tempWriteSid, workspaceWriteSid } = acl;

  let ownedTempDir;
  let sandbox;
  let initialized = false;
  let cacheGrant;
  try {
    ownedTempDir = mkdtempSync(join(parsed.temp, 'dsh-'));
    // One capability-SID identity for all roots: deterministic from the first
    // canonical workspace path (the SID string is not a secret; its power is
    // defined solely by the ACEs that name it on the granted trees).
    const writeSid = workspaceWriteSid(parsed.workspaces[0]);
    sandbox = new AclSandbox({
      writableDirs: parsed.workspaces,
      tempDir: ownedTempDir,
      mode: 'workspace-write',
      writeSid,
      tempWriteSid: tempWriteSid(ownedTempDir),
    });
    await sandbox.init();
    initialized = true;

    // Persistent package-manager caches: give the same capability SID a
    // STANDING grant on the cache root (ACE + ambient-delete deny + Low
    // label; new files inherit the ACE and pass the kernel's second pass).
    // Standing edits survive dispose() — they are the cross-command reuse
    // cache, same lifecycle as the workspace roots.
    try {
      cacheGrant = AclWriteGrant.create(writeSid);
      cacheGrant.add(parsed.temp, true);
    } catch (error) {
      fail(`cache-root grant failed for ${parsed.temp}: ${error instanceof Error ? error.message : String(error)}`);
    }

    // Child env inherits this process's block (lpEnvironment NULL): rewrite
    // the temp entries so TMP/TEMP stay per-command private, while the
    // package-manager caches land in the PERSISTENT granted cache dirs.
    process.env.TMP = ownedTempDir;
    process.env.TEMP = ownedTempDir;
    process.env.npm_config_cache = join(parsed.temp, 'npm');
    process.env.PIP_CACHE_DIR = join(parsed.temp, 'pip');
    process.env.UV_CACHE_DIR = join(parsed.temp, 'uv');

    const child = sandbox.spawn({
      command: parsed.command,
      args: parsed.args,
      stdio: 'inherit',
    });
    const result = await child.wait();
    return result.exitCode;
  } finally {
    // Cleanup failures must not mask the child's exit code: report and go on.
    // cacheGrant.dispose() frees the SIDs but keeps its standing cache-root
    // edits in place (that is the cross-command reuse cache).
    if (cacheGrant !== undefined) {
      try {
        cacheGrant.dispose();
      } catch (error) {
        process.stderr.write(
          `${RUNNER_SIGNATURE}: cleanup: ${error instanceof Error ? error.message : String(error)}\n`,
        );
      }
    }
    if (initialized) {
      try {
        sandbox?.dispose();
      } catch (error) {
        process.stderr.write(
          `${RUNNER_SIGNATURE}: cleanup: ${error instanceof Error ? error.message : String(error)}\n`,
        );
      }
    }
    if (ownedTempDir !== undefined) {
      try {
        rmSync(ownedTempDir, { recursive: true, force: true });
      } catch (error) {
        process.stderr.write(
          `${RUNNER_SIGNATURE}: cleanup: ${error instanceof Error ? error.message : String(error)}\n`,
        );
      }
    }
  }
}

main().then(
  (exitCode) => {
    process.exitCode = exitCode;
  },
  (error) => {
    if (!(error instanceof RunnerFailure)) {
      process.stderr.write(
        `${RUNNER_SIGNATURE}: ${error instanceof Error ? error.message : String(error)}\n`,
      );
    }
    process.exitCode = RUNNER_FAILURE_EXIT;
  },
);
