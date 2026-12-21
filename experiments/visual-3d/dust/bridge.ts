import { randomUUID } from "node:crypto";
import type { Plugin } from "vite";
import { execute, probe } from "./sandbox.ts";
import { decode } from "./geometry.ts";
import { inference, presets, normalize } from "./protocol.ts";
export function bridge(): Plugin {
  const token = randomUUID();
  const approved = [
    ...Object.values(presets),
    ...(process.env.DUST_ENDPOINTS || "").split(",").filter(Boolean),
  ].map(normalize);
  const vision = (process.env.DUST_VISION_ENDPOINTS || "")
    .split(",")
    .filter(Boolean)
    .map(normalize);
  const capacity = [1, 2, 3].includes(Number(process.env.DUST_CONCURRENCY))
    ? Number(process.env.DUST_CONCURRENCY)
    : 1;
  let busy = 0;
  return {
    name: "dust-loopback",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__dust", async (req, res) => {
        const origin = "127.0.0.1:" + req.socket.localPort;
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("Content-Type", "application/x-ndjson");
        if (
          req.method !== "POST" ||
          req.headers.host !== origin ||
          req.socket.remoteAddress !== "127.0.0.1" ||
          req.headers.origin !== "http://" + origin ||
          req.headers["content-type"] !== "application/json"
        ) {
          res.writeHead(403).end();
          return;
        }
        if (req.url === "/session") {
          res.end(JSON.stringify({ token }));
          return;
        }
        if (req.headers["x-dust"] !== token) {
          res.writeHead(403).end();
          return;
        }
        if (busy >= capacity) {
          res.end(JSON.stringify({ error: "Worker busy" }));
          return;
        }
        busy++;
        const ac = new AbortController();
        res.on("close", () => ac.abort());
        let key = "";
        function emit(event: object) {
          const line = JSON.stringify(event);
          if (key && ("delta" in event || "models" in event) && line.includes(key))
            throw Error("Credential echoed");
          if (!res.destroyed) res.write(line + "\n");
        }
        try {
          let body = "";
          req.setEncoding("utf8");
          for await (const chunk of req) {
            body += chunk;
            if (body.length > 4000000) throw Error("Request too large");
          }
          const input = JSON.parse(body);
          const { action, cfg, prompt, images } = input;
          key = input.key || "";
          if (
            typeof key !== "string" ||
            key.length > 4096 ||
            (key && JSON.stringify({ cfg, prompt }).includes(key))
          )
            throw Error("Invalid credential");
          let source = probe;
          if (action !== "doctor") {
            if (!approved.includes(normalize(cfg.base)))
              throw Error("Endpoint not approved. Set DUST_ENDPOINTS and restart.");
            if (
              !Number.isInteger(cfg.timeout) ||
              cfg.timeout < 1 ||
              cfg.timeout > 3600 ||
              !Number.isInteger(cfg.tokens) ||
              cfg.tokens < 1 ||
              cfg.tokens > 15000
            )
              throw Error("Invalid timeout or token budget");
            if (action === "models") {
              await inference(cfg, key, "", ac.signal, emit);
              return;
            }
            if (!prompt?.trim() || !cfg.model?.trim()) throw Error("Enter a model and prompt");
            if (action === "review") {
              if (!vision.includes(normalize(cfg.base)))
                throw Error("Approve this local model server in DUST_VISION_ENDPOINTS");
              if (
                images?.length !== 6 ||
                !images.every((x: string) => x.startsWith("data:image/jpeg;base64,"))
              )
                throw Error("Expected six snapshots");
              await inference(cfg, key, prompt, ac.signal, emit, images);
              return;
            }
            if (action !== "generate") throw Error("Unknown action");
            emit({ stage: "Generating program" });
            source = (await inference(cfg, key, prompt, ac.signal, emit))!;
          }
          emit({ stage: "Validating program" });
          const start = Date.now();
          const { glb, ...worker } = await execute(source, ac.signal, (s) =>
            emit({
              stage: (
                {
                  validated: "Preparing sandbox",
                  executing: "Executing Sand3D",
                  exporting: "Exporting GLB",
                } as Record<string, string>
              )[s],
            })
          );
          emit({ stage: "Validating geometry" });
          const t = Date.now(),
            stats = decode(Uint8Array.from(glb).buffer).stats;
          emit({
            stats,
            worker: { ...worker, totalMs: t - start, validationMs: Date.now() - t },
            asset: action === "doctor" ? undefined : glb.toString("base64"),
          });
        } catch (e) {
          res.write(
            JSON.stringify({
              error:
                e instanceof Error && !/JSON|fetch failed/i.test(e.message)
                  ? e.message.slice(0, 160)
                  : "Connection or response failed. Check server and endpoint.",
            }) + "\n"
          );
        } finally {
          busy--;
          res.end();
        }
      });
    },
  };
}
