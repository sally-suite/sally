/*
 * landlock-exec: filesystem-confinement exec wrapper for the agent-loop shell
 * tool (enterprise full-access preset).
 *
 * Usage:
 *   landlock-exec [--ro PATH]... [--rw PATH]... -- COMMAND [ARG]...
 *
 * Applies a Landlock ruleset (Linux 5.13+, unprivileged, no capabilities
 * needed) restricting this process and all children to:
 *   - read/execute under every --ro path
 *   - full access under every --rw path
 * then execs COMMAND. Everything else on the filesystem is denied by the
 * kernel — commands cannot read other users' workspaces or server secrets.
 *
 * Exit codes: 126 Landlock unavailable (caller should treat as unsupported),
 * 125 internal error, 127 exec failure.
 *
 * Build: cc -O2 -Wall -o landlock-exec landlock-exec.c
 * See enterprise-chat/docs/permission-mode-enterprise-design.md §3.2.
 */
#ifdef __linux__
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/prctl.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <unistd.h>

/* u64 without <linux/types.h>: musl toolchains don't pull it in. */
typedef unsigned long long ll_u64;

/* Landlock ABI v1 filesystem access rights (linux/landlock.h, inlined so the
 * helper builds on any toolchain regardless of kernel-headers vintage). */
#define LL_EXECUTE   (1ULL << 0)
#define LL_WRITE_FILE (1ULL << 1)
#define LL_READ_FILE (1ULL << 2)
#define LL_READ_DIR  (1ULL << 3)
#define LL_REMOVE_DIR (1ULL << 4)
#define LL_REMOVE_FILE (1ULL << 5)
#define LL_MAKE_CHAR (1ULL << 6)
#define LL_MAKE_DIR  (1ULL << 7)
#define LL_MAKE_REG  (1ULL << 8)
#define LL_MAKE_SOCK (1ULL << 9)
#define LL_MAKE_FIFO (1ULL << 10)
#define LL_MAKE_BLOCK (1ULL << 11)
#define LL_MAKE_SYM  (1ULL << 12)
#define LL_RIGHTS_V1 0x1FFFULL

/* Landlock syscall numbers: identical on x86_64 and aarch64 (444/445). */
#ifndef __NR_landlock_create_ruleset
#define __NR_landlock_create_ruleset 444
#endif
#ifndef __NR_landlock_add_rule
#define __NR_landlock_add_rule 445
#endif
#ifndef __NR_landlock_restrict_self
#define __NR_landlock_restrict_self 446
#endif

/* Layout-compatible stand-ins for the landlock.h structs.
 * landlock_add_rule(2) is SYSCALL_DEFINE4: (ruleset_fd, rule_type,
 * rule_attr, flags) — rule_type is a standalone argument, NOT a field
 * inside the rule_attr struct. rule_attr points directly at a
 * landlock_path_beneath_attr (no wrapper). */
struct ll_ruleset_attr { ll_u64 handled_access_fs; };
struct ll_path_beneath_attr { ll_u64 allowed_access; int parent_fd; };
#define LL_RULE_PATH_BENEATH 1

static int ll_create_ruleset(ll_u64 handled) {
  struct ll_ruleset_attr attr = { .handled_access_fs = handled };
  return (int)syscall(__NR_landlock_create_ruleset, &attr, sizeof(attr), 0u);
}

static int ll_add_path_rule(int ruleset_fd, ll_u64 access, int parent_fd) {
  struct ll_path_beneath_attr a;
  memset(&a, 0, sizeof(a));
  a.allowed_access = access;
  a.parent_fd = parent_fd;
  return (int)syscall(__NR_landlock_add_rule, ruleset_fd, LL_RULE_PATH_BENEATH, &a, 0u);
}

static int ll_restrict(int ruleset_fd) {
  return (int)syscall(__NR_landlock_restrict_self, ruleset_fd, 0u);
}

static void add_path(int ruleset_fd, ll_u64 access, const char *p) {
  int fd = open(p, O_PATH | O_CLOEXEC);
  if (fd < 0) {
    /* Missing optional paths (e.g. /lib64 on some images) are skipped. */
    fprintf(stderr, "[landlock-exec] warn: cannot open %s: %s\n", p, strerror(errno));
    return;
  }
  if (ll_add_path_rule(ruleset_fd, access, fd) != 0) {
    fprintf(stderr, "[landlock-exec] error: add rule %s: %s\n", p, strerror(errno));
    exit(125);
  }
  close(fd);
}

int main(int argc, char **argv) {
  ll_u64 handled = LL_RIGHTS_V1;
  ll_u64 ro = LL_EXECUTE | LL_READ_FILE | LL_READ_DIR;
  ll_u64 rw = LL_RIGHTS_V1;
  int ruleset_fd, i = 1;
  const char *ro_paths[64], *rw_paths[64];
  int n_ro = 0, n_rw = 0;

  /* --probe: try to create a ruleset and report availability via exit code
   * (0 = Landlock works, 126 = unsupported). Used by the server at startup to
   * feature-detect — kernel release strings alone are not reliable (e.g.
   * Docker Desktop's linuxkit kernel reports 6.x but lacks Landlock). */
  if (argc == 2 && strcmp(argv[1], "--probe") == 0) {
    ruleset_fd = ll_create_ruleset(handled);
    if (ruleset_fd < 0) {
      fprintf(stderr, "[landlock-exec] probe: Landlock unavailable: %s\n", strerror(errno));
      return 126;
    }
    close(ruleset_fd);
    return 0;
  }

  while (i < argc && strcmp(argv[i], "--") != 0) {
    if (strcmp(argv[i], "--ro") == 0 && i + 1 < argc && n_ro < 64) {
      ro_paths[n_ro++] = argv[++i];
    } else if (strcmp(argv[i], "--rw") == 0 && i + 1 < argc && n_rw < 64) {
      rw_paths[n_rw++] = argv[++i];
    } else {
      fprintf(stderr, "usage: landlock-exec [--ro PATH]... [--rw PATH]... -- CMD [ARG]...\n");
      return 125;
    }
    i++;
  }
  if (i >= argc || n_rw == 0) {
    fprintf(stderr, "[landlock-exec] error: at least one --rw path and a command are required\n");
    return 125;
  }
  i++; /* skip "--" */

  ruleset_fd = ll_create_ruleset(handled);
  if (ruleset_fd < 0) {
    if (errno == ENOSYS || errno == EOPNOTSUPP || errno == EINVAL) {
      fprintf(stderr, "[landlock-exec] error: Landlock unsupported by kernel: %s\n", strerror(errno));
      return 126;
    }
    fprintf(stderr, "[landlock-exec] error: create ruleset: %s\n", strerror(errno));
    return 125;
  }
  for (int k = 0; k < n_ro; k++) add_path(ruleset_fd, ro, ro_paths[k]);
  for (int k = 0; k < n_rw; k++) add_path(ruleset_fd, rw, rw_paths[k]);

  /* Restricting requires NO_NEW_PRIVS so the sandbox cannot be escaped by
   * execing a setuid binary. */
  if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) != 0) {
    fprintf(stderr, "[landlock-exec] error: prctl(NO_NEW_PRIVS): %s\n", strerror(errno));
    return 125;
  }
  if (ll_restrict(ruleset_fd) != 0) {
    fprintf(stderr, "[landlock-exec] error: restrict_self: %s\n", strerror(errno));
    return 125;
  }
  close(ruleset_fd);

  execvp(argv[i], &argv[i]);
  fprintf(stderr, "[landlock-exec] error: exec %s: %s\n", argv[i], strerror(errno));
  return 127;
}
#else /* !__linux__ */
#include <stdio.h>
int main(void) {
  fprintf(stderr, "[landlock-exec] error: Landlock is Linux-only\n");
  return 126;
}
#endif
