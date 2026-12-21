import type { DocumentPosition } from "../../types/position";
import type { Calendar } from "./calendar";
import type { Action, Key, State } from "./model";
import type { Command, ReaderContext } from "./storage";

interface CommitResult {
  key: Key;
  after: State;
}
interface SessionOptions {
  document: string;
  initial: ReaderContext;
  calendar: () => Calendar;
  submit: (input: Command) => Promise<CommitResult>;
}

function fieldOf(action: Action) {
  if (typeof action === "string" || "Pick" in action) return "intent";
  return "Priority" in action ? "priority" : action.Flag[0];
}

/** Serial adapter for one mounted reader. Retries reuse the entire captured
 * payload, including its clock, renderer anchor and observed heads. */
export function createReaderStopSession({ document, initial, calendar, submit }: SessionOptions) {
  let checkpointRequest = initial.currentRequest;
  let heads = { ...initial.heads };
  const actions = new Map<string, string>();
  let pending: { requestId: string; signature: string; field: string; input: Command } | null =
    null;
  let working = false;

  async function run(
    requestId: string,
    field: string,
    mutation: Command["mutation"],
    capture?: () => DocumentPosition | null
  ) {
    if (working) throw new Error("A reading decision is already saving");
    const signature = JSON.stringify(mutation);
    if (pending?.requestId === requestId && pending.signature !== signature)
      throw new Error("Request ID already used");
    if (pending?.requestId !== requestId) {
      const now = calendar();
      const position = capture?.();
      if (capture && !position) throw new Error("Reader position is not ready");
      pending = {
        requestId,
        signature,
        field,
        input: {
          version: 2,
          owner: initial.owner,
          generation: initial.generation,
          document,
          request: requestId,
          now: now.now,
          zone: now.zone,
          expected: heads[field] ?? [],
          mutation,
          ...(position
            ? {
                checkpoint: {
                  revision: initial.revision,
                  expectedRequest: checkpointRequest,
                  position,
                },
              }
            : {}),
        },
      };
    }
    working = true;
    try {
      const saved = await submit(pending.input);
      heads[pending.field] = [saved.key];
      if (pending.input.checkpoint) checkpointRequest = requestId;
      if ("Decide" in mutation) actions.set(requestId, field);
      pending = null;
      return { requestId, state: saved.after };
    } finally {
      working = false;
    }
  }

  return {
    refresh: (context: ReaderContext) => {
      if (context.owner !== initial.owner || context.generation !== initial.generation)
        return "replaced";
      if (working) return "busy";
      checkpointRequest = context.currentRequest;
      // Position captures still belong to the source revision opened by the
      // reader. A remote content edit cannot relabel those coordinates.
      heads = { ...context.heads };
      return "updated";
    },
    commit: (requestId: string, action: Action, capture: () => DocumentPosition | null) =>
      run(
        requestId,
        fieldOf(action),
        { Decide: action },
        action === "Continue" ||
          action === "Skip" ||
          (typeof action === "object" &&
            ("Pick" in action || ("Flag" in action && action.Flag[0] === "done" && action.Flag[1])))
          ? capture
          : undefined
      ),
    undo: (requestId: string, original: string) => {
      const field = actions.get(original);
      if (!field) throw new Error("The original reading decision is unavailable");
      return run(requestId, field, { Undo: original });
    },
  };
}
