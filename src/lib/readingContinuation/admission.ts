import type { Calendar, Gate } from "./calendar";
import { initial, legacyPriority, type Key, type State } from "./model";

export type AdmissionOrigin =
  | "create"
  | "segmentation"
  | "notebooklm"
  | "podcast_ingestion"
  | "legacy_import"
  | "restore_direct"
  | "restore_copy";

export interface AdmissionInput {
  origin: AdmissionOrigin;
  documentId: string;
  sourceKey?: string;
  explicitDate?: string | null;
  explicitPriority?: boolean;
  prioritySlider?: number | null;
  generation: string;
}

export interface AdmittedDocument {
  documentId: string;
  generation: string;
  state: State;
  ticket: Key;
  deduplicated: boolean;
}

export class DocumentAdmissionRegistry {
  private readonly actor: string;
  private nextSeq: bigint;
  private readonly bySource = new Map<string, AdmittedDocument>();
  private readonly byDoc = new Map<string, AdmittedDocument>();

  constructor(actor: string, startSeq = 0n) {
    if (!actor) throw new Error("Missing admission actor");
    this.actor = actor;
    this.nextSeq = startSeq;
  }

  admit(input: AdmissionInput, calendar: Calendar): AdmittedDocument {
    if (!input.documentId || !input.generation) {
      throw new Error("Invalid document identity");
    }
    if (input.sourceKey) {
      const existing = this.bySource.get(input.sourceKey);
      if (existing) {
        return { ...structuredClone(existing), deduplicated: true };
      }
    }
    const existingDoc = this.byDoc.get(input.documentId);
    if (existingDoc && input.origin !== "restore_copy") {
      return { ...structuredClone(existingDoc), deduplicated: true };
    }

    const gate: Gate | null = input.explicitDate ? calendar.civilGate(input.explicitDate) : null;
    this.nextSeq += 1n;
    const ticket: Key = ["0", this.actor, this.nextSeq.toString()];
    const state: State = {
      ...initial(),
      priority: legacyPriority(
        Boolean(input.explicitPriority),
        input.prioritySlider ?? undefined,
        undefined
      ),
      intent: {
        gate,
        source: gate ? "Manual" : null,
        resume: null,
        skip: null,
        demoted: null,
      },
    };
    const row: AdmittedDocument = {
      documentId: input.documentId,
      generation: input.generation,
      state,
      ticket,
      deduplicated: false,
    };
    if (input.sourceKey) this.bySource.set(input.sourceKey, structuredClone(row));
    this.byDoc.set(input.documentId, structuredClone(row));
    return row;
  }
}
