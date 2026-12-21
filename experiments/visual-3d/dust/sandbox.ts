import { decode } from "./geometry.ts";
import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
export const probe = 'import sand3d as s3d\ndef part():\n    return s3d.box("test", w=2, d=3, h=4)';
function syntaxMessage(data: Buffer) {
  const match =
    data.length <= 32 &&
    /^(syntax|indent|unfinished) ([0-9]{1,6}) ([0-9]{1,6})$/.exec(data.toString("utf8"));
  const label = "Python syntax error";
  if (!match || match[2] === "0") return label;
  const hint =
    match[1] === "indent"
      ? " (indentation)"
      : match[1] === "unfinished"
        ? " (unfinished expression or string)"
        : "";
  return label + " on line " + match[2] + (match[3] === "0" ? "" : ", column " + match[3]) + hint;
}

function policyMessage(data: Buffer) {
  const reasons = {
    numeric: "unsupported NumPy operation",
    module: "unsupported import",
    identifier: "restricted name or operation",
    construct: "unsupported statement or complexity limit",
  };
  const match =
    data.length <= 32 &&
    /^(numeric|module|identifier|construct) ([0-9]{1,6})$/.exec(data.toString("utf8"));
  return match
    ? `Program policy rejected line ${match[2]} (${reasons[match[1] as keyof typeof reasons]})`
    : "Program policy rejected";
}

export function unpack(data: Buffer) {
  const split = data.indexOf(10);
  if (split < 0 || split > 256 || data.length - split - 1 > 16 << 20)
    throw Error("Invalid export size");
  const stats = JSON.parse(data.subarray(0, split).toString());
  if (
    !Array.isArray(stats) ||
    stats.length !== 3 ||
    !stats.every((v) => Number.isFinite(v) && v >= 0 && v < 1e8)
  )
    throw Error("Invalid worker manifest");
  const [execution, exportSeconds, peakKiB] = stats;
  return { execution, exportSeconds, peakKiB, glb: data.subarray(split + 1) };
}
export async function execute(
  source: string,
  signal: AbortSignal,
  stage = (s: string) => {},
  ms = 60000
) {
  signal.throwIfAborted();
  const root = homedir() + "/.cache/plethora-dust";
  if (
    !existsSync(root + "/python/bin/python3.13") ||
    !existsSync(root + "/guard.so") ||
    !existsSync("/usr/bin/bwrap")
  )
    throw Error("Sandbox unavailable. Run npm run visual3d:dust:setup on Linux.");
  if (!source.trim() || Buffer.byteLength(source) > 262144) throw Error("Program size rejected");
  const args = [
    "--unshare-all",
    "--unshare-user",
    "--disable-userns",
    "--die-with-parent",
    "--new-session",
    "--uid",
    "65534",
    "--gid",
    "65534",
    "--cap-drop",
    "ALL",
    "--ro-bind",
    "/usr/lib",
    "/usr/lib",
    "--symlink",
    "usr/lib",
    "/lib",
    "--symlink",
    "usr/lib",
    "/lib64",
    "--ro-bind",
    root + "/packages",
    "/packages",
    "--ro-bind",
    root + "/python",
    "/python",
    "--ro-bind",
    root + "/guard.so",
    "/guard.so",
    "--ro-bind",
    resolve(import.meta.dirname, "worker.py"),
    "/worker.py",
    "--dev-bind",
    "/dev/null",
    "/dev/null",
    "--proc",
    "/proc",
    "--remount-ro",
    "/proc",
    "--size",
    "67108864",
    "--tmpfs",
    "/tmp",
    "--remount-ro",
    "/",
    "--chdir",
    "/tmp",
    "--clearenv",
    "--setenv",
    "HOME",
    "/tmp",
    "--setenv",
    "OPENBLAS_NUM_THREADS",
    "1",
    "--setenv",
    "OMP_NUM_THREADS",
    "2",
    "--setenv",
    "MALLOC_ARENA_MAX",
    "2",
    "/python/bin/python3.13",
    "-IB",
    "/worker.py",
  ];
  return new Promise<ReturnType<typeof unpack>>((ok, fail) => {
    const child = spawn("/usr/bin/bwrap", args, { env: {}, stdio: "pipe" });
    let bytes = 0,
      log = 0,
      error = "";
    const chunks: Buffer[] = [];
    function stop(reason: string) {
      error = reason;
      child.kill("SIGKILL");
    }
    const abort = () => stop("Cancelled");
    signal.addEventListener("abort", abort, { once: true });
    const timer = setTimeout(() => stop("Sandbox timeout"), ms);
    child.stdin.on("error", () => {});
    child.stdin.end(source);
    child.stdout.on("data", (b) => {
      if ((bytes += b.length) > 16777473) stop("GLB too large");
      else chunks.push(b);
    });
    child.stderr.on("data", (b) => {
      if ((log += b.length) > 65536) return stop("Worker log limit");
      for (const line of String(b).split("\n"))
        if (["validated", "executing", "exporting"].includes(line)) stage(line);
    });
    child.on("error", () => stop("Cannot launch Bubblewrap"));
    child.on("close", (code) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      if (error || code !== 0)
        return fail(
          Error(
            error ||
              ({
                11: code === 11 ? syntaxMessage(Buffer.concat(chunks)) : undefined,
                12: code === 12 ? policyMessage(Buffer.concat(chunks)) : undefined,
                13: "Sand3D execution failed",
              }[code ?? 0] ??
                "Isolation or GLB export failed. Run sandbox doctor.")
          )
        );
      try {
        ok(unpack(Buffer.concat(chunks)));
      } catch {
        fail(Error("Invalid worker output"));
      }
    });
  });
}
if (process.argv[1]?.endsWith("/dust/sandbox.ts"))
  execute(probe, new AbortController().signal, console.log).then((r) =>
    console.log("Verified isolated export", decode(Uint8Array.from(r.glb).buffer).stats)
  );
