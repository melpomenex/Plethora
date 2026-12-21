#define _GNU_SOURCE
#include <errno.h>
#include <sched.h>
#include <seccomp.h>
#include <sys/prctl.h>
#include <sys/resource.h>
#include <unistd.h>

int restrict_worker(void) {
  if (!getuid() || prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0))
    return -1;
  scmp_filter_ctx ctx = seccomp_init(SCMP_ACT_ALLOW);
  if (!ctx)
    return -1;
  const char *deny[] = {"socket",
                        "socketpair",
                        "connect",
                        "fork",
                        "vfork",
                        "execve",
                        "execveat",
                        "mount",
                        "umount2",
                        "unshare",
                        "setns",
                        "ptrace",
                        "process_vm_writev",
                        "process_vm_readv",
                        "keyctl",
                        "add_key",
                        "request_key",
                        "bpf",
                        "perf_event_open",
                        "userfaultfd",
                        "io_uring_setup",
                        "open_by_handle_at",
                        "memfd_create",
                        "fsopen",
                        "open_tree",
                        "move_mount",
                        "mount_setattr",
                        "kexec_load",
                        "reboot",
                        "init_module",
                        "finit_module",
                        "delete_module",
                        "setsid",
                        "setpgid",
                        "kill",
                        "pidfd_getfd",
                        NULL};
  for (int i = 0; deny[i]; i++)
    if (seccomp_rule_add(ctx, SCMP_ACT_ERRNO(EPERM),
                         seccomp_syscall_resolve_name(deny[i]), 0))
      return -1;
  if (seccomp_rule_add(ctx, SCMP_ACT_ERRNO(ENOSYS), SCMP_SYS(clone3), 0) ||
      seccomp_rule_add(ctx, SCMP_ACT_ERRNO(EPERM), SCMP_SYS(clone), 1,
                       SCMP_A0(SCMP_CMP_MASKED_EQ, CLONE_THREAD, 0)))
    return -1;
  return seccomp_load(ctx);
}
